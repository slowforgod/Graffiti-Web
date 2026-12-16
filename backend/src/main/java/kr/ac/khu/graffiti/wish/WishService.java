package kr.ac.khu.graffiti.wish;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import kr.ac.khu.graffiti.common.error.ApiException;
import kr.ac.khu.graffiti.common.error.ErrorCode;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

/**
 * Hanging, editing and deleting your own wishes (christmas API.md §3). No page queue (W-14): the per-guest
 * limit is the {@code (user_id, slot)} unique key (W-05) and the per-minute cap is {@link WishMinuteGate} (W-06).
 */
@Service
class WishService {

    static final ZoneId KOREA = ZoneId.of("Asia/Seoul");

    record Mine(int limit, int used, List<WishStore.Wish> wishes) {
    }

    private final WishStore store;
    private final WishBoard board;
    private final WishProperties props;
    private final WishSeason season;
    private final WishMinuteGate gate;
    private final Clock clock;

    WishService(WishStore store, WishBoard board, WishProperties props, Clock clock) {
        this.store = store;
        this.board = board;
        this.props = props;
        this.season = props.season();
        this.gate = new WishMinuteGate(props.createsPerMinute(), clock);
        this.clock = clock;
    }

    WishSeason.Phase phase() {
        return season.phase(clock.instant());
    }

    WishStore.Wish create(long userId, String raw) {
        requireOpen(true);
        String text = checked(raw);
        boolean admitted = false;
        for (int attempt = 0; attempt < 2; attempt++) {
            int slot = freeSlot(userId);
            if (!admitted) {
                if (!gate.tryAcquire()) {
                    throw new ApiException(ErrorCode.WISH_BUSY, Map.of("retryAfterSec", gate.secondsLeftInMinute()));
                }
                admitted = true;
            }
            try {
                long id = store.insert(userId, slot, text, now());
                board.invalidate();
                return store.find(id).orElseThrow();
            } catch (DuplicateKeyException e) {
                // Another request of the same guest took this slot; read again once (W-05).
            }
        }
        throw limitReached();
    }

    WishStore.Wish edit(long userId, long id, String raw) {
        WishStore.Wish wish = own(userId, id);
        requireOpen(true);
        if (wish.status() == WishStore.Status.HIDDEN) {
            throw new ApiException(ErrorCode.WISH_HIDDEN);
        }
        String text = checked(raw);
        if (!store.edit(id, userId, text, now())) {
            throw stillThere(id);
        }
        board.invalidate();
        return store.find(id).orElseThrow();
    }

    void delete(long userId, long id) {
        WishStore.Wish wish = own(userId, id);
        requireOpen(false);
        if (wish.status() == WishStore.Status.HIDDEN) {
            throw new ApiException(ErrorCode.WISH_HIDDEN);
        }
        if (!store.delete(id, userId)) {
            throw stillThere(id);
        }
        board.invalidate();
    }

    Mine mine(long userId) {
        List<WishStore.Wish> wishes = store.mine(userId);
        return new Mine(props.maxPerGuest(), wishes.size(), wishes);
    }

    /** W-10: only someone with a hanging wish sees the keywords. */
    void requireHanging(long userId) {
        if (!store.hasHanging(userId)) {
            throw new ApiException(ErrorCode.WISH_KEYWORDS_LOCKED);
        }
    }

    private WishStore.Wish own(long userId, long id) {
        WishStore.Wish wish = store.find(id).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
        if (wish.userId() != userId) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        return wish;
    }

    /** {@code writing}: new text (closed after closes-at); otherwise a delete, which stays allowed (W-12). */
    private void requireOpen(boolean writing) {
        WishSeason.Phase phase = phase();
        if (phase == WishSeason.Phase.BEFORE) {
            ZonedDateTime opens = season.opensAt().atZone(KOREA);
            String when = opens.getMonthValue() + "월 " + opens.getDayOfMonth() + "일 "
                    + (opens.getHour() < 12 ? "오전 " : "오후 ") + hour12(opens.getHour())
                    + "시" + (opens.getMinute() == 0 ? "" : " " + opens.getMinute() + "분");
            throw new ApiException(ErrorCode.WISH_NOT_OPEN, "아직 소원을 걸 수 없어요. " + when + "에 열려요.", null);
        }
        if (writing && phase == WishSeason.Phase.CLOSED) {
            throw new ApiException(ErrorCode.WISH_CLOSED);
        }
    }

    private static int hour12(int hour) {
        int h = hour % 12;
        return h == 0 ? 12 : h;
    }

    private String checked(String raw) {
        WishText.Result result = WishText.check(raw, props.maxLength(), props.maxCodePoints());
        if (!result.ok()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    Map.of("field", "text", "reason", result.problem().name()));
        }
        return result.text();
    }

    private int freeSlot(long userId) {
        Set<Integer> taken = new HashSet<>();
        store.mine(userId).forEach(w -> taken.add(w.slot()));
        for (int slot = 1; slot <= props.maxPerGuest(); slot++) {
            if (!taken.contains(slot)) {
                return slot;
            }
        }
        throw limitReached();
    }

    private ApiException limitReached() {
        return new ApiException(ErrorCode.WISH_LIMIT_REACHED,
                "소원은 " + props.maxPerGuest() + "개까지 걸 수 있어요.", Map.of("limit", props.maxPerGuest()));
    }

    /** The conditional write found nothing: the wish was hidden or deleted in between. */
    private ApiException stillThere(long id) {
        return store.find(id).map(w -> new ApiException(ErrorCode.WISH_HIDDEN))
                .orElseGet(() -> new ApiException(ErrorCode.NOT_FOUND));
    }

    private Instant now() {
        return clock.instant();
    }
}

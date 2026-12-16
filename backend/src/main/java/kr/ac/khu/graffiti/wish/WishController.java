package kr.ac.khu.graffiti.wish;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import kr.ac.khu.graffiti.auth.Access;
import kr.ac.khu.graffiti.auth.AuthUser;
import kr.ac.khu.graffiti.auth.CurrentUser;
import kr.ac.khu.graffiti.common.error.ApiException;
import kr.ac.khu.graffiti.common.error.ErrorCode;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * The wish tree for everyone (christmas API.md §2–§3). Reading is public; writing is for an
 * {@link Access#AUTHOR} (a guest who is not banned, W-03). The author comes from the session only (SEC-02).
 */
@RestController
class WishController {

    private static final ObjectMapper STRICT = JsonMapper.builder()
            .enable(JsonParser.Feature.STRICT_DUPLICATE_DETECTION).build();

    record Tree(int heightCm, int count, List<Card> wishes) {
    }

    record Card(String id, String text) {
    }

    record MyWish(String id, String text, String status) {
    }

    record Mine(int limit, int used, List<MyWish> wishes) {
    }

    record TreeSize(int baseHeightCm, int stepCm, int cardsPerStep) {
    }

    record Season(String phase, Instant opensAt, Instant closesAt, Instant now, boolean rootRedirect, int maxLength,
            int maxPerGuest, long pollIntervalSec, TreeSize tree) {
    }

    record Keyword(String keyword, int count) {
    }

    record Report(Instant asOf, int total, List<Keyword> keywords) {
    }

    record Keywords(Report report) {
    }

    private final WishService wishes;
    private final WishBoard board;
    private final WishStore store;
    private final WishProperties props;
    private final java.time.Clock clock;

    WishController(WishService wishes, WishBoard board, WishStore store, WishProperties props, java.time.Clock clock) {
        this.wishes = wishes;
        this.board = board;
        this.store = store;
        this.props = props;
        this.clock = clock;
    }

    @GetMapping("/api/wishes/season")
    Season season() {
        WishSeason.Phase phase = wishes.phase();
        WishProperties.Tree t = props.tree();
        return new Season(phase.name(), props.opensAt().toInstant(), props.closesAt().toInstant(), clock.instant(),
                props.rootRedirect() && phase != WishSeason.Phase.BEFORE, props.maxLength(), props.maxPerGuest(),
                props.pollInterval().toSeconds(), new TreeSize(t.baseHeightCm(), t.stepCm(), t.cardsPerStep()));
    }

    @GetMapping("/api/wishes")
    Tree tree() {
        WishBoard.Snapshot s = board.snapshot();
        return new Tree(s.heightCm(), s.count(),
                s.wishes().stream().map(w -> new Card(Long.toString(w.id()), w.text())).toList());
    }

    @GetMapping("/api/wishes/mine")
    Mine mine(@CurrentUser(Access.LOGIN) AuthUser user) {
        WishService.Mine mine = wishes.mine(user.id());
        return new Mine(mine.limit(), mine.used(), mine.wishes().stream().map(WishController::mine).toList());
    }

    @PostMapping("/api/wishes")
    @ResponseStatus(HttpStatus.CREATED)
    MyWish create(@CurrentUser(Access.AUTHOR) AuthUser user, @RequestBody(required = false) String body) {
        return mine(wishes.create(user.id(), text(body)));
    }

    @PutMapping("/api/wishes/{id}")
    MyWish edit(@CurrentUser(Access.AUTHOR) AuthUser user, @PathVariable String id,
            @RequestBody(required = false) String body) {
        long wishId = id(id);
        return mine(wishes.edit(user.id(), wishId, text(body)));
    }

    @DeleteMapping("/api/wishes/{id}")
    ResponseEntity<Void> delete(@CurrentUser(Access.AUTHOR) AuthUser user, @PathVariable String id) {
        wishes.delete(user.id(), id(id));
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/wishes/keywords")
    Keywords keywords(@CurrentUser(Access.LOGIN) AuthUser user) {
        wishes.requireHanging(user.id());
        return new Keywords(store.latestReport().map(WishController::report).orElse(null));
    }

    static Report report(WishStore.StoredReport stored) {
        try {
            List<Keyword> keywords = List.of(STRICT.readValue(stored.keywordsJson(), Keyword[].class));
            return new Report(stored.asOf(), stored.total(), keywords);
        } catch (Exception e) {
            throw new IllegalStateException("stored keyword report is not readable", e);
        }
    }

    /** A wish id is a positive decimal number; anything else names no wish. */
    static long id(String raw) {
        if (raw == null || !raw.matches("[1-9][0-9]{0,17}")) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }
        return Long.parseLong(raw);
    }

    /** Exactly {@code {"text": "..."}}; anything else is refused (SEC-02). */
    private static String text(String body) {
        JsonNode node;
        try {
            node = body == null ? null : STRICT.readTree(body);
        } catch (Exception e) {
            node = null;
        }
        if (node == null || !node.isObject() || node.size() != 1 || !node.path("text").isTextual()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, Map.of("field", "body", "reason", "not_allowed"));
        }
        return node.get("text").asText();
    }

    private static MyWish mine(WishStore.Wish w) {
        return new MyWish(Long.toString(w.id()), w.text(), w.status().name());
    }
}

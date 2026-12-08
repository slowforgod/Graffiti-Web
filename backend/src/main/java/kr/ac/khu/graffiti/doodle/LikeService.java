package kr.ac.khu.graffiti.doodle;

import java.time.Clock;
import java.util.List;
import kr.ac.khu.graffiti.common.error.ApiException;
import kr.ac.khu.graffiti.common.error.ErrorCode;
import kr.ac.khu.graffiti.page.PageReader;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

/**
 * Likes (D-49): one per person per doodle, taken back with unlike. Only doodles on the canvas of the current
 * page can be liked (INV-04). Outside the page queue: a like changes no page state (INV-01, INV-02).
 */
@Service
class LikeService {

    /** The doodle's like count after the change and whether the caller likes it now. */
    record Result(long doodleId, int likes, boolean liked) {
    }

    private final LikeQuery query;
    private final PageReader pages;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    LikeService(LikeQuery query, PageReader pages, ApplicationEventPublisher events, Clock clock) {
        this.query = query;
        this.pages = pages;
        this.events = events;
        this.clock = clock;
    }

    Result like(long userId, long doodleId) {
        LikeQuery.Target target = onCanvas(doodleId);
        boolean changed = query.like(doodleId, userId, clock.instant());
        return settle(target, changed, true);
    }

    Result unlike(long userId, long doodleId) {
        LikeQuery.Target target = onCanvas(doodleId);
        boolean changed = query.unlike(doodleId, userId);
        return settle(target, changed, false);
    }

    /** The most liked doodles of the current page (D-50). */
    List<ChunkDoodleQuery.Row> top(long pageId, int limit) {
        pages.requireCurrent(pageId);
        return query.top(pageId, limit);
    }

    List<Long> mine(long userId, long pageId) {
        pages.requireCurrent(pageId);
        return query.mine(userId, pageId);
    }

    /** {@code NOT_FOUND} when there is no such doodle, {@code PAGE_ENDED} off the current page, {@code STATE_CONFLICT} off the canvas. */
    private LikeQuery.Target onCanvas(long doodleId) {
        LikeQuery.Target target = query.target(doodleId).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
        if (target.pageId() != pages.current().id()) {
            throw new ApiException(ErrorCode.PAGE_ENDED);
        }
        if (!"PUBLISHED".equals(target.status())) {
            throw new ApiException(ErrorCode.STATE_CONFLICT);
        }
        return target;
    }

    // Repeating a like or an unlike changes nothing and tells nobody.
    private Result settle(LikeQuery.Target target, boolean changed, boolean liked) {
        int likes = query.count(target.id());
        if (changed) {
            events.publishEvent(new DoodleLikesChanged(target.pageId(), target.id(), likes, query.chunks(target.id())));
        }
        return new Result(target.id(), likes, liked);
    }
}

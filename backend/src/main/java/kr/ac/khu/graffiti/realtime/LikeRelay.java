package kr.ac.khu.graffiti.realtime;

import kr.ac.khu.graffiti.doodle.DoodleLikesChanged;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/** Relays a changed like count as {@code doodle:likes} to the chunk topics of the doodle (API.md §6, D-49). */
@Component
class LikeRelay {

    private final Broadcaster broadcaster;

    LikeRelay(Broadcaster broadcaster) {
        this.broadcaster = broadcaster;
    }

    @EventListener
    void onLikes(DoodleLikesChanged e) {
        RealtimeEvents.DoodleLikesEvent event =
                new RealtimeEvents.DoodleLikesEvent(Long.toString(e.doodleId()), e.likes());
        e.chunks().forEach(chunk -> broadcaster.toChunk(e.pageId(), chunk, event));
    }
}

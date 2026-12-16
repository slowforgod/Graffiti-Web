package kr.ac.khu.graffiti.wish;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * W-09: the hanging wishes and the tree height, kept in memory because every visitor reads the same list every
 * 10 seconds. Writes through the wish API drop it at once; a delete the wish code does not see (a guest's
 * wipe cascading from {@code users}) shows once the copy is older than {@code board-max-age}.
 */
@Component
class WishBoard {

    record Snapshot(int heightCm, int count, List<WishStore.Hanging> wishes, Instant readAt) {
    }

    private final WishStore store;
    private final TreeHeight tree;
    private final WishProperties props;
    private final Clock clock;
    private volatile Snapshot snapshot;

    WishBoard(WishStore store, WishProperties props, Clock clock) {
        this.store = store;
        this.tree = props.treeHeight();
        this.props = props;
        this.clock = clock;
    }

    Snapshot snapshot() {
        Snapshot current = snapshot;
        Instant now = clock.instant();
        if (current == null || !now.isBefore(current.readAt().plus(props.boardMaxAge()))
                || now.isBefore(current.readAt())) {
            List<WishStore.Hanging> wishes = store.hanging();
            current = new Snapshot(tree.heightCm(wishes.size()), wishes.size(), wishes, now);
            snapshot = current;
        }
        return current;
    }

    void invalidate() {
        snapshot = null;
    }
}

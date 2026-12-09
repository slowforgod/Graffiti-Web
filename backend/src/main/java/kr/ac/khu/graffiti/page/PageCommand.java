package kr.ac.khu.graffiti.page;

import java.time.Instant;
import java.util.List;

/**
 * Work for the page command queue (INV-01). Each command names the page it targets; a command for a
 * page that is not current fails with {@code PAGE_ENDED} (INV-04).
 *
 * @param <R> result type
 */
public sealed interface PageCommand<R> {

    /** Dispatches to the handler; runs on the queue thread only. */
    R executeOn(PageCommandHandler handler);

    /** Adds ({@code delta = +1}) or removes ({@code -1}) one doodle's cells. May start the countdown. */
    record ApplyFootprint(long pageId, Footprint footprint, int delta) implements PageCommand<PageSnapshot> {

        @Override
        public PageSnapshot executeOn(PageCommandHandler handler) {
            return handler.applyFootprint(this);
        }
    }

    /**
     * Takes the author's post for {@code pageId} (D-12, INV-08): {@code BANNED} or {@code COOLDOWN} when they
     * may not post now. Admins are exempt and leave no trace.
     */
    record ReservePost(long pageId, long userId) implements PageCommand<Reservation> {

        @Override
        public Reservation executeOn(PageCommandHandler handler) {
            return handler.reservePost(this);
        }
    }

    /** Publishes a checked doodle on its page: inserts it, adds its cells and may start the countdown. */
    record PublishDoodle(PostStore.NewDoodle doodle, Footprint footprint) implements PageCommand<Published> {

        @Override
        public Published executeOn(PageCommandHandler handler) {
            return handler.publish(this);
        }
    }

    /**
     * Stores a doodle moderation kept off the canvas: {@code status} REJECTED or HELD (D-42, PROPOSED), with a
     * {@code moderation_action(AI, REJECT|HOLD)} row. No cells change; the post stays taken (D-12).
     */
    record WithholdDoodle(PostStore.NewDoodle doodle, String status) implements PageCommand<Long> {

        @Override
        public Long executeOn(PageCommandHandler handler) {
            return handler.withhold(this);
        }
    }

    /**
     * An admin publishes a HELD or REJECTED ({@code from}) doodle of the current page: like {@link PublishDoodle}
     * but updating the stored row, with {@code moderation_action(ADMIN, APPROVE|RESTORE)}. {@code doodle} is the
     * stored row, for the broadcast.
     */
    record PublishWithheld(long doodleId, PostStore.NewDoodle doodle, String from, Footprint footprint, long adminId)
            implements PageCommand<Published> {

        @Override
        public Published executeOn(PageCommandHandler handler) {
            return handler.publishWithheld(this);
        }
    }

    /** An admin rejects a HELD doodle, on any page; {@code moderation_action(ADMIN, REJECT)}. */
    record RejectHeld(long doodleId, long authorId, long adminId) implements PageCommand<Boolean> {

        @Override
        public Boolean executeOn(PageCommandHandler handler) {
            return handler.rejectHeld(this);
        }
    }

    /**
     * An admin takes a PUBLISHED doodle off the canvas as REJECTED (the filter let it through), on any page;
     * {@code moderation_action(ADMIN, REJECT)} with {@code detail.from = PUBLISHED}. The row and its
     * {@code moderation_state} stay, so it joins the admin-rejected doodles. On the current page its cells are
     * removed and viewers get {@code doodle:removed}; {@code footprint} is null when the service saw an ended page.
     */
    record RejectPublished(long doodleId, long pageId, long authorId, Footprint footprint, List<Integer> chunks,
            long adminId) implements PageCommand<Boolean> {

        public RejectPublished {
            chunks = List.copyOf(chunks);
        }

        @Override
        public Boolean executeOn(PageCommandHandler handler) {
            return handler.rejectPublished(this);
        }
    }

    /**
     * The author deletes their own published doodles of the current page (D-13), all or none: each row must still
     * be PUBLISHED and theirs, else {@code STATE_CONFLICT}. Removes their cells; the post is not given back (INV-08).
     */
    record RemoveDoodles(long pageId, long authorId, List<Removal> removals) implements PageCommand<List<Long>> {

        public RemoveDoodles {
            removals = List.copyOf(removals);
        }

        @Override
        public List<Long> executeOn(PageCommandHandler handler) {
            return handler.removeDoodles(this);
        }
    }

    /**
     * The author replaces their own published drawing with an edited one (D-57): inserts {@code doodle} as a new
     * PUBLISHED row, turns {@code old} DELETED with {@code replaced_by} pointing at it, and swaps their cells in one
     * transaction. {@code STATE_CONFLICT} when {@code old} is no longer PUBLISHED and theirs on the page. Viewers
     * get {@code doodle:published} for the new row, then {@code doodle:removed} for the old one.
     */
    record ReplaceDoodle(long authorId, Removal old, PostStore.NewDoodle doodle, Footprint footprint)
            implements PageCommand<Published> {

        @Override
        public Published executeOn(PageCommandHandler handler) {
            return handler.replace(this);
        }
    }

    /**
     * The user withdraws (D-63): deletes them and all their rows for good, and takes their doodles of the current
     * page off the canvas. {@code removals} must be exactly their PUBLISHED doodles of {@code pageId}, else
     * {@code STATE_CONFLICT} (a post or page turn came in between; the caller reads again).
     */
    record WithdrawUser(long pageId, long userId, List<Removal> removals) implements PageCommand<Boolean> {

        public WithdrawUser {
            removals = List.copyOf(removals);
        }

        @Override
        public Boolean executeOn(PageCommandHandler handler) {
            return handler.withdraw(this);
        }
    }

    /** One doodle to take off the canvas: its cells, and the chunk topics that showed it. */
    record Removal(long doodleId, Footprint footprint, List<Integer> chunks) {

        public Removal {
            chunks = List.copyOf(chunks);
        }
    }

    /** Gives a reserved post back when it was not published for reasons not the author's (D-28). */
    record ReleasePost(Reservation reservation) implements PageCommand<Boolean> {

        @Override
        public Boolean executeOn(PageCommandHandler handler) {
            return handler.release(this);
        }
    }

    /** A post taken at {@code reservedAt}; {@code previous} is the {@code last_posted_at} it replaced. */
    record Reservation(long userId, Instant reservedAt, Instant previous, boolean exempt) {
    }

    record Published(long doodleId, Instant publishedAt) {
    }

    /** Ends the page when its scheduled end has passed and opens the next one. */
    record EndPage(long pageId) implements PageCommand<PageSnapshot> {

        @Override
        public PageSnapshot executeOn(PageCommandHandler handler) {
            return handler.endPage(this);
        }
    }

    /** Reads the current page. */
    record GetPageSnapshot() implements PageCommand<PageSnapshot> {

        @Override
        public PageSnapshot executeOn(PageCommandHandler handler) {
            return handler.snapshot();
        }
    }

    /** Reads the occupancy bitmap of {@code pageId}, which must be the current page (D-08). */
    record GetMinimap(long pageId) implements PageCommand<Minimap> {

        @Override
        public Minimap executeOn(PageCommandHandler handler) {
            return handler.minimap(this);
        }
    }

    /** Startup only: returns the live page id, creating page seq 1 (or the next seq) when none exists. */
    record EnsureLivePage() implements PageCommand<Long> {

        @Override
        public Long executeOn(PageCommandHandler handler) {
            return handler.ensureLivePage();
        }
    }

    /** Startup only: makes {@code pageId} current with a grid rebuilt outside the queue (INV-02, D-25). */
    record InstallPage(long pageId, OccupancyGrid grid) implements PageCommand<PageSnapshot> {

        @Override
        public PageSnapshot executeOn(PageCommandHandler handler) {
            return handler.install(this);
        }
    }
}

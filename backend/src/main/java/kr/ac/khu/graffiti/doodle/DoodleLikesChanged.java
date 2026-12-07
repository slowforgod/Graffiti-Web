package kr.ac.khu.graffiti.doodle;

import java.util.List;

/**
 * The like count of a doodle changed (D-49). Relayed as {@code doodle:likes} to the chunk topics the doodle
 * touches. Carries no user (SEC-13): who liked is never public.
 */
public record DoodleLikesChanged(long pageId, long doodleId, int likes, List<Integer> chunks) {
}

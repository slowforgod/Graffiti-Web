package kr.ac.khu.graffiti.page;

/** Why a page ended. {@code MAX_LIFETIME} is kept only for pages that ended before D-69 removed the 7-day limit. */
public enum PageEndReason {
    OCCUPANCY, MAX_LIFETIME
}

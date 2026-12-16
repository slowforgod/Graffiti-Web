package kr.ac.khu.graffiti.wish;

/** W-08: the tree starts at {@code baseCm} and grows {@code stepCm} for every {@code cardsPerStep} hanging cards. */
public record TreeHeight(int baseCm, int stepCm, int cardsPerStep) {

    public int heightCm(int cards) {
        return baseCm + stepCm * (cards / cardsPerStep);
    }
}

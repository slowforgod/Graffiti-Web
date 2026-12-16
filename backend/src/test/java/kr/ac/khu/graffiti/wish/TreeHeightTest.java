package kr.ac.khu.graffiti.wish;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** W-08, 19 AC-13..AC-15: 1 m plus 10 cm for every 5 hanging cards. */
class TreeHeightTest {

    private final TreeHeight tree = new TreeHeight(100, 10, 5);

    @ParameterizedTest(name = "{0} cards -> {1} cm")
    @CsvSource({"0,100", "1,100", "4,100", "5,110", "9,110", "10,120", "100,300", "500,1100"})
    void growsTenCentimetresEveryFiveCards(int cards, int cm) {
        assertThat(tree.heightCm(cards)).isEqualTo(cm);
    }
}

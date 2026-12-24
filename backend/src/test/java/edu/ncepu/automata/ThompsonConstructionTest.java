package edu.ncepu.automata;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.List;
import java.util.Set;
import java.util.stream.Stream;

import static edu.ncepu.automata.AutomatonAcceptance.accepts;
import static edu.ncepu.automata.ThompsonConstruction.convert;
import static org.junit.jupiter.api.Assertions.*;

class ThompsonConstructionTest {
    @Test
    void precedenceAndGrouping() {
        var nfa = convert("a|bc*");
        for (String word : List.of("a", "b", "bc", "bcc")) assertTrue(accepts(nfa, word), word);
        for (String word : List.of("", "ac", "ab", "c")) assertFalse(accepts(nfa, word), word);
        var grouped = convert(" ( a | b ) c* ");
        assertTrue(accepts(grouped, "ac"));
        assertFalse(accepts(grouped, "abc"));
        assertTrue(accepts(convert("ab|cd|ef"), "cd"));
        assertTrue(accepts(convert("a(b|c)*d"), "acbbd"));
    }

    static Stream<Arguments> syntaxErrors() {
        return Stream.of(
                Arguments.of("", 0, "请填写"), Arguments.of("(a|b", 0, "左括号"),
                Arguments.of("a(b(c)", 1, "左括号"), Arguments.of("ab)", 2, "右括号"),
                Arguments.of("a()", 2, "操作数"), Arguments.of("|a", 0, "操作数"),
                Arguments.of("a| ", 1, "操作数"), Arguments.of("a||b", 2, "操作数"),
                Arguments.of("(a|)", 3, "操作数"), Arguments.of("a  |*b", 4, "操作数"),
                Arguments.of("💡)", 1, "右括号"), Arguments.of("a\\", 1, "反斜杠"),
                Arguments.of("\\q", 0, "转义"), Arguments.of("\\ε", 0, "保留"),
                Arguments.of("a,b", 1, "逗号"));
    }

    @ParameterizedTest
    @MethodSource("syntaxErrors")
    void syntaxReportsTheOriginalCodePoint(String expression, int index, String reason) {
        var error = assertThrows(InvalidAutomaton.class, () -> convert(expression));
        assertEquals("expression[" + index + "]", error.field());
        assertTrue(error.getMessage().contains(reason));
    }

    @Test
    void epsilonAndEmptyLanguageAreDifferentEvenInsideLargerExpressions() {
        var epsilon = convert("ε");
        assertTrue(epsilon.alphabet().isEmpty());
        assertTrue(accepts(epsilon, ""));
        assertFalse(accepts(epsilon, "ε"));
        assertFalse(accepts(epsilon, "a"));
        var empty = convert("∅");
        assertFalse(accepts(empty, ""));
        assertFalse(accepts(empty, "a"));
        assertFalse(accepts(convert("a∅b"), "ab"));
        assertTrue(accepts(convert("aεb"), "ab"));
        assertTrue(accepts(convert("∅*"), ""));
        assertTrue(accepts(convert("(ε|a)*"), "aaa"));
    }

    @Test
    void closureAndEscapedMetacharacters() {
        var star = convert("a*");
        assertTrue(accepts(star, ""));
        assertTrue(accepts(star, "aaa"));
        assertFalse(accepts(star, "b"));
        for (String symbol : List.of("*", "|", "(", ")", "\\", "∅")) {
            var literal = convert("\\" + symbol);
            assertEquals(List.of(symbol), literal.alphabet());
            assertTrue(accepts(literal, symbol));
            assertFalse(accepts(literal, ""));
            assertFalse(accepts(literal, symbol + symbol));
        }
        assertTrue(accepts(convert("💡\\|中"), "💡|中"));
    }

    @Test
    void deepGroupingDoesNotDependOnTheJavaCallStack() {
        var nfa = convert("(".repeat(5000) + "a" + ")".repeat(5000));
        assertTrue(accepts(nfa, "a"));
    }

    @Test
    void sampleCThroughoutThePipeline() {
        var nfa = convert("(a|b)*abb");
        assertEquals(List.of("a", "b"), nfa.alphabet());
        assertEquals(14, nfa.states().size());
        assertEquals(1, nfa.acceptStates().size());
        assertEquals(nfa, new AutomatonValidator().validate(nfa));
        for (var row : nfa.matrix().values()) assertEquals(Set.of("a", "b", "ε"), row.keySet());
        var dfa = new SubsetConstruction().convert(nfa).dfa();
        assertEquals(5, dfa.states().size());
        var minimal = new DfaMinimizer().minimize(dfa).dfa();
        assertEquals(4, minimal.states().size());
        for (var machine : List.of(nfa, dfa, minimal)) {
            for (String word : List.of("abb", "aabb", "babb")) assertTrue(accepts(machine, word), word);
            for (String word : List.of("", "ab", "abba")) assertFalse(accepts(machine, word), word);
            for (int n = 1; n < 128; n++) {
                String word = Integer.toBinaryString(n).substring(1).replace('0', 'a').replace('1', 'b');
                assertEquals(word.endsWith("abb"), accepts(machine, word), word);
            }
        }
    }
}

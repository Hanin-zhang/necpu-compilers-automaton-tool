package edu.ncepu.automata;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static edu.ncepu.automata.AutomatonAcceptance.accepts;
import static edu.ncepu.automata.LanguageEquivalence.counterexample;
import static edu.ncepu.automata.ThompsonConstruction.convert;
import static org.junit.jupiter.api.Assertions.*;

class StateEliminationTest {
    private static final List<String> AB = List.of("a", "b");
    private static final Automaton A = new Automaton(List.of("0", "1", "2"), AB, "0", Set.of("2"),
            Map.of("0", Map.of("a", Set.of("1"), "b", Set.of("0")), "1", Map.of("b", Set.of("2"))));
    private static final Automaton B = new Automaton(List.of("A", "B", "C", "D"), AB, "A", Set.of("D"),
            Map.of("A", row("B", "C"), "B", row("D", "A"), "C", row("D", "A"), "D", row("D", "D")));

    private static Map<String, Set<String>> row(String a, String b) {
        return Map.of("a", Set.of(a), "b", Set.of(b));
    }

    private String roundTrip(Automaton input) {
        var normalized = new AutomatonValidator().validate(input);
        var result = new StateElimination().convert(normalized);
        var restored = convert(result.expression());
        var witness = counterexample(input, restored);
        assertTrue(witness.isEmpty(), () -> result.expression() + " 反例 " + witness);
        return result.expression();
    }

    @Test
    void emptyLanguageEmptyWordAndLoop() {
        assertEquals("∅", roundTrip(new Automaton(List.of("q"), AB, "q", Set.of(), Map.of("q", row("q","q")))));
        assertEquals("ε", roundTrip(new Automaton(List.of("q"), List.of(), "q", Set.of("q"), Map.of())));
        assertEquals("a*", roundTrip(new Automaton(List.of("q"), List.of("a"), "q", Set.of("q"),
                Map.of("q", Map.of("a", Set.of("q"))))));
    }

    @Test
    void tableOneAndSampleB() {
        assertEquals("b*ab", roundTrip(A));
        assertTrue(counterexample(A, convert("b*ab")).isEmpty());
        roundTrip(B);
        var c = convert("(a|b)*abb");
        var restored = convert(roundTrip(c));
        for (int i = 1; i < 128; i++) {
            var word = Integer.toBinaryString(i).substring(1).replace('0', 'a').replace('1', 'b');
            assertEquals(word.endsWith("abb"), accepts(restored, word), word);
        }
        var dfa = new SubsetConstruction().convert(c).dfa();
        roundTrip(dfa);
        roundTrip(new DfaMinimizer().minimize(dfa).dfa());
    }

    @Test
    void multipleFinalsParallelEdgesEpsilonCyclesAndUnreachableStates() {
        var nfa = new Automaton(List.of("start","end","q","dead","isolated"), AB, "start",
                Set.of("start", "end", "isolated"), Map.of(
                "start", Map.of("ε", Set.of("q"), "a", Set.of("q","end"), "b", Set.of("q")),
                "q", Map.of("ε", Set.of("start"), "b", Set.of("end")),
                "end", Map.of("a", Set.of("dead")), "dead", row("dead","dead")));
        roundTrip(nfa);
        var result = new StateElimination().convert(new AutomatonValidator().validate(nfa));
        assertEquals(Set.of("start", "end", "q"), Set.copyOf(result.eliminationOrder()));
        assertEquals("∅", roundTrip(convert("a∅b")));
    }

    @Test
    void productSearchDistinguishesEmptyWordFromNoWitnessAndFindsShortestPath() {
        assertTrue(counterexample(convert("a|b"), convert("b|a")).isEmpty());
        assertEquals(Optional.of(List.of()), counterexample(convert("a*"), convert("aa*")));
        assertEquals(Optional.of(List.of("a","b")), counterexample(convert("ab|aaaa"), convert("∅")));
        assertEquals(Optional.of(List.of("b")), counterexample(convert("a"), convert("a|b")));
        assertEquals(Optional.of(List.of("id")), counterexample(convert("\\{id}"), convert("id")));
    }

    @ParameterizedTest
    @ValueSource(strings = {"(a|b)*c", "(a|\\*)b", "ε|a", "a(∅|b)*", "(ε|a)*", "a*b*a*",
            "(\\||\\*|\\(|\\)|\\\\|\\∅)*", "💡|中", "\\{id}*\\{x\\}y}a", "\\{a\\\\b}"})
    void precedenceAndEscaping(String expression) {
        roundTrip(convert(expression));
    }

    @Test
    void allTwoStateUnaryEpsilonNfasSurviveRoundTrip() {
        // 固定初态 0。四个单元格和终态集合各有四种取值，共 4^5 种。
        var subsets = List.of(Set.<String>of(), Set.of("0"), Set.of("1"), Set.of("0", "1"));
        for (int bits = 0; bits < 1024; bits++) {
            var machine = new Automaton(List.of("0", "1"), List.of("a"), "0", subsets.get(bits >> 8),
                    Map.of("0", Map.of("a", subsets.get(bits & 3), "ε", subsets.get((bits >> 2) & 3)),
                           "1", Map.of("a", subsets.get((bits >> 4) & 3), "ε", subsets.get((bits >> 6) & 3))));
            var restored = convert(roundTrip(machine));
            for (String word : List.of("", "a", "aa", "aaa")) {
                assertEquals(accepts(machine, word), accepts(restored, word), () -> machine + " / " + word);
            }
        }
    }

    @Test
    void atomicSymbolsSurviveAndMalformedDelimitersAreRejected() {
        var input = new Automaton(List.of("s","t"), List.of("id"), "s", Set.of("t"),
                Map.of("s", Map.of("id", Set.of("t"))));
        assertEquals("\\{id}", roundTrip(input));
        assertTrue(accepts(convert("\\{id}"), List.of("id")));
        assertFalse(accepts(convert("\\{id}"), "id"));
        for (String invalid : List.of("\\{", "\\{}", "\\{ε}", "\\{a\\x}")) {
            assertThrows(InvalidAutomaton.class, () -> convert(invalid));
        }
    }
}

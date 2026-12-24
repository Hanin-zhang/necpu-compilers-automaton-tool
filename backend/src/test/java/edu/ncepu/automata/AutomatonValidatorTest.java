package edu.ncepu.automata;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

class AutomatonValidatorTest {
    private static final List<String> STATES = List.of("0", "1", "2");
    private static final List<String> ALPHABET = List.of("a", "b");
    private final AutomatonValidator validator = new AutomatonValidator();

    @Test
    void sampleACompletesAllSixCells() {
        var input = new Automaton(STATES, ALPHABET, "0", Set.of("2"),
                Map.of("0", Map.of("a", Set.of("1"), "b", Set.of("0")),
                       "1", Map.of("b", Set.of("2"))));
        var result = validator.validate(input);
        assertEquals(Map.of(
                "0", Map.of("a", Set.of("1"), "b", Set.of("0")),
                "1", Map.of("a", Set.of(), "b", Set.of("2")),
                "2", Map.of("a", Set.of(), "b", Set.of())), result.matrix());
        assertEquals(result, validator.validate(result));
    }

    @Test
    void epsilonIsAnExtraColumnAndMultipleTargetsArePreserved() {
        var input = new Automaton(STATES, ALPHABET, "0", Set.of(),
                Map.of("1", Map.of("ε", Set.of("0", "2"))));
        var result = validator.validate(input);
        assertEquals(ALPHABET, result.alphabet());
        assertEquals(Set.of(), result.acceptStates());
        assertEquals(Set.of("0", "2"), result.matrix().get("1").get("ε"));
        assertEquals(Set.of(), result.matrix().get("0").get("ε"));
    }

    static Stream<Arguments> invalidDefinitions() {
        return Stream.of(
                Arguments.of(new Automaton(List.of("0", "0"), ALPHABET, "0", Set.of(), Map.of()), "states[1]"),
                Arguments.of(new Automaton(STATES, ALPHABET, null, Set.of(), Map.of()), "startState"),
                Arguments.of(new Automaton(STATES, ALPHABET, "0", Set.of("9"), Map.of()), "acceptStates"),
                Arguments.of(new Automaton(STATES, ALPHABET, "0", Set.of(),
                        Map.of("1", Map.of("a", Set.of("9")))), "matrix[1][a]"),
                Arguments.of(new Automaton(STATES, ALPHABET, "0", Set.of(),
                        Map.of("9", Map.of())), "matrix[9]"),
                Arguments.of(new Automaton(STATES, ALPHABET, "0", Set.of(),
                        Map.of("0", Map.of("x", Set.of("1")))), "matrix[0][x]"),
                Arguments.of(new Automaton(STATES, List.of("ε"), "0", Set.of(), Map.of()), "alphabet"),
                Arguments.of(new Automaton(STATES, List.of("a", "a"), "0", Set.of(), Map.of()), "alphabet[1]"),
                Arguments.of(new Automaton(STATES, ALPHABET, "0", Set.of(), null), "matrix")
        );
    }

    @ParameterizedTest
    @MethodSource("invalidDefinitions")
    void identifiesInvalidField(Automaton input, String field) {
        var error = assertThrows(InvalidAutomaton.class, () -> validator.validate(input));
        assertEquals(field, error.field());
        assertFalse(error.getMessage().isBlank());
    }
}

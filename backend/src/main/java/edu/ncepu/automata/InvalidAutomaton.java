package edu.ncepu.automata;

public class InvalidAutomaton extends IllegalArgumentException {
    private final String field;

    public InvalidAutomaton(String field, String message) {
        super(message);
        this.field = field;
    }

    public String field() {
        return field;
    }
}

package edu.ncepu.automata;

import com.fasterxml.jackson.databind.JsonMappingException;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class AutomatonController {
    private final AutomatonValidator validator = new AutomatonValidator();

    record SimulationRequest(Automaton machine, List<String> symbols) {}

    @PostMapping("/api/automata/simulate")
    public AutomatonSimulator.Result simulate(@RequestBody SimulationRequest request) {
        if (request.machine() == null) throw new InvalidAutomaton("machine", "请提供自动机");
        return new AutomatonSimulator().simulate(validator.validate(request.machine()), request.symbols());
    }

    @PostMapping("/api/automata/validate")
    public Automaton validate(@RequestBody Automaton automaton) {
        return validator.validate(automaton);
    }

    @PostMapping("/api/automata/determinize")
    public SubsetConstruction.Result determinize(@RequestBody Automaton automaton) {
        return new SubsetConstruction().convert(validator.validate(automaton));
    }

    @PostMapping("/api/automata/minimize")
    public DfaMinimizer.Result minimize(@RequestBody Automaton automaton) {
        return new DfaMinimizer().minimize(validator.validate(automaton));
    }

    @PostMapping("/api/automata/to-regex")
    public StateElimination.Result toRegex(@RequestBody Automaton automaton) {
        return new StateElimination().convert(validator.validate(automaton));
    }

    record RegexRequest(String expression) {}

    @PostMapping("/api/automata/from-regex")
    public Automaton fromRegex(@RequestBody RegexRequest request) {
        return ThompsonConstruction.convert(request.expression());
    }

    record Problem(String field, String message) {}

    @ExceptionHandler(InvalidAutomaton.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Problem invalid(InvalidAutomaton error) {
        return new Problem(error.field(), error.getMessage());
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Problem malformed(HttpMessageNotReadableException error) {
        if (error.getCause() instanceof JsonMappingException mapping && !mapping.getPath().isEmpty()) {
            var path = new StringBuilder();
            for (var item : mapping.getPath()) {
                String key = item.getFieldName() == null ? String.valueOf(item.getIndex()) : item.getFieldName();
                if (path.isEmpty()) {
                    path.append(key);
                } else {
                    path.append('[').append(key).append(']');
                }
            }
            return new Problem(path.toString(), "请检查字段名称和数据类型");
        }
        return new Problem("body", "请求体必须是格式正确的自动机 JSON 对象");
    }
}

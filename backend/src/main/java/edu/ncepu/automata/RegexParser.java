package edu.ncepu.automata;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;

/** 将中缀正规式转成后缀序列。位置按 Unicode 码点计数，保留原输入中的空白。 */
final class RegexParser {
    enum Kind { OPEN, UNION, CONCAT, STAR, SYMBOL, EPSILON, EMPTY }
    record Token(Kind kind, int index, String symbol) {
        Token(Kind kind, int index) {
            this(kind, index, null);
        }
    }

    private static final String ESCAPED = "|*()\\∅";

    // 用 \{id} 区分单个符号 id 和两个符号 i、d 的连接。
    static String literal(String symbol) {
        if (symbol.codePointCount(0, symbol.length()) == 1 && !symbol.equals(",") && !symbol.equals("，")) {
            return ESCAPED.contains(symbol) ? "\\" + symbol : symbol;
        }
        return "\\{" + symbol.replace("\\", "\\\\").replace("}", "\\}") + "}";
    }

    static List<Token> parse(String expression) {
        if (expression == null) throw new InvalidAutomaton("expression", "请填写正规式");
        int[] input = expression.codePoints().toArray();
        var output = new ArrayList<Token>();
        var operators = new ArrayDeque<Token>();
        boolean afterAtom = false;
        for (int i = 0; i < input.length; i++) {
            int c = input[i];
            if (Character.isWhitespace(c) || Character.isSpaceChar(c)) continue;
            // 两个相邻的原子之间补连接运算。连接只弹出同优先级的连接。
            if (afterAtom && c != '|' && c != ')' && c != '*') {
                if (!operators.isEmpty() && operators.peek().kind() == Kind.CONCAT) output.add(operators.pop());
                operators.push(new Token(Kind.CONCAT, i));
            }
            switch (c) {
                case '(' -> {
                    operators.push(new Token(Kind.OPEN, i));
                    afterAtom = false;
                }
                case ')' -> {
                    while (!operators.isEmpty() && operators.peek().kind() != Kind.OPEN) output.add(operators.pop());
                    if (operators.isEmpty()) throw error(i, "右括号没有匹配的左括号");
                    if (!afterAtom) throw error(i, "右括号前缺少操作数");
                    operators.pop();
                }
                case '|' -> {
                    if (!afterAtom) throw error(i, "并集左侧缺少操作数");
                    while (!operators.isEmpty() && operators.peek().kind() != Kind.OPEN) output.add(operators.pop());
                    operators.push(new Token(Kind.UNION, i));
                    afterAtom = false;
                }
                case '*' -> {
                    if (!afterAtom) throw error(i, "闭包前缺少操作数");
                    output.add(new Token(Kind.STAR, i));
                }
                default -> {
                    int start = i;
                    if (c == '\\') {
                        if (++i == input.length) throw error(start, "反斜杠后缺少转义字符");
                        c = input[i];
                        if (c == '{') {
                            StringBuilder symbol = new StringBuilder();
                            while (++i < input.length && input[i] != '}') {
                                if (input[i] == '\\') {
                                    if (++i == input.length || (input[i] != '\\' && input[i] != '}')) {
                                        throw error(i - 1, "符号内部只能转义反斜杠和右花括号");
                                    }
                                }
                                symbol.appendCodePoint(input[i]);
                            }
                            if (i == input.length) throw error(start, "符号缺少右花括号");
                            String value = symbol.toString();
                            if (value.isBlank() || !value.equals(value.strip()) || value.equals("ε")) {
                                throw error(start, "符号不能为空、带首尾空白或使用保留字符 ε");
                            }
                            output.add(new Token(Kind.SYMBOL, start, value));
                        } else {
                            if (c == 'ε') throw error(start, "ε 保留给空转移，不能作为普通符号");
                            if (ESCAPED.indexOf(c) < 0) throw error(start, "不支持该转义，请检查反斜杠后的字符");
                            output.add(new Token(Kind.SYMBOL, start, Character.toString(c)));
                        }
                    } else if (c == 'ε') {
                        output.add(new Token(Kind.EPSILON, i));
                    } else if (c == '∅') {
                        output.add(new Token(Kind.EMPTY, i));
                    } else {
                        if (c == ',' || c == '，') throw error(i, "编辑器使用逗号分隔符号，请直接连接相邻符号");
                        output.add(new Token(Kind.SYMBOL, i, Character.toString(c)));
                    }
                    afterAtom = true;
                }
            }
        }
        if (operators.isEmpty() && !afterAtom) throw error(0, "请填写正规式，空串用 ε 表示");
        while (!operators.isEmpty()) {
            var op = operators.pop();
            if (op.kind() == Kind.OPEN) throw error(op.index(), "左括号缺少匹配的右括号");
            if (!afterAtom) throw error(op.index(), "并集右侧缺少操作数");
            output.add(op);
        }
        return output;
    }

    private static InvalidAutomaton error(int index, String message) {
        return new InvalidAutomaton("expression[" + index + "]", message);
    }
}

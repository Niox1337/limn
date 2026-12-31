import {
  blockComment,
  CODE_OPER,
  codeLang,
  cs,
  esc,
  type GrammarBuilder,
  lineComment,
  lit,
  p,
  regexLiteral,
  rule,
  sigilIdent,
  skip,
  strSpec,
  type SyntaxRule,
  type Trans,
} from "../dsl/index.ts";

const groovyEsc = esc.backslash("u4", "oct3");

const groovyBraceSkip = skip()
  .quote('"')
  .quote("'")
  .quote("`", { multiline: true, raw: true });

// `${...}` and `$name` inside double-quoted and slashy strings.
const groovyInterp = (g: GrammarBuilder): readonly SyntaxRule[] => [
  lit("${", "kwd", { trans: g.push("interpStart") }),
  sigilIdent("$", { emit: "var" }),
];

export default codeLang({
  name: "groovy",
  aliases: ["gradle", "jenkinsfile"],
  group: "app",
  filenames: ["jenkinsfile", "jenkinsfile.*"],
  extensions: ["groovy", "gradle"],
  rules: (g, ctx) => {
    const slashyStr = g.interpString("slashyStr", {
      close: "/",
      multiline: true,
      escLits: ["\\/"],
      extraRules: groovyInterp(g),
    });
    // A slashy string can only start where an operand is expected. After a value `/` divides.
    const operandMode = (name: string, open: Trans, onDefault: Trans) =>
      g
        .mode(name)
        .skipSpaces()
        .onNewline(g.stay())
        .onDefault(onDefault)
        .rules(blockComment("/*", "*/"), lineComment("//"), lit("/", "str", { trans: open }));
    const operand = operandMode("operand", g.to(slashyStr), g.popReconsume());
    const slash = p.seq("/", p.notLook(p.char(cs.of("/*"))));
    const nested = (name: string, ...prefix: readonly SyntaxRule[]) => {
      const body = g.mode(name).skipSpaces();
      ctx.inheritRoot(body, { prefix });
      return operandMode(`${name}Start`, g.push(slashyStr, { returnTo: body }), g.toReconsume(body));
    };
    // `/ b` on its own line continues a division (including chained ` / c` and trailing comments)
    // unless a closing slash on the line terminates a slashy string.
    const nonWsSlash = cs.not(cs.allWs, "/");
    const divTerm = p.seq(
      p.span(cs.ws, { min: 1 }),
      p.span(nonWsSlash, { min: 1 }),
      p.repeat(p.seq(p.span(cs.ws, { min: 1 }), p.span(nonWsSlash, { min: 1 }))),
    );
    const divides = p.seq(
      divTerm,
      p.repeat(p.seq(p.span(cs.ws, { min: 1 }), "/", divTerm)),
      p.span(cs.ws),
      p.choice(p.atEol(), "//", "/*"),
    );
    nested("interp", lit("}", "kwd", { trans: g.pop() }));
    const braces = nested("braces", lit("}", "punct", { trans: g.pop() }));
    // A line break ends a statement except inside parentheses and brackets, where `/` still divides.
    const parens = nested(
      "parens",
      rule(slash.emit("oper"), { atLineStart: true }),
      lit([")", "]"], "punct", { trans: g.pop() }),
    );
    ctx.onWord(["assert", "case", "else", "in", "return"], g.push(operand));
    return [
      rule(p.seq(slash.emit("str"), p.notLook(divides)), {
        atLineStart: true,
        trans: g.push(slashyStr),
      }),
      // Groovy slashy regex pattern (`~/^release-\d+$/`) before `$/.../$` so trailing `$/` doesn't open dollar-slashy.
      regexLiteral("", { prefix: "~" }),
      // Groovy dollar-slashy strings: $/.../$ with $$, $/ escapes and $var / ${...} interpolation.
      rule(
        p.seq(
          p.lit("$/").emit("str"),
          p.repeat(
            p.choice(
              p.span(cs.not("$/"), { min: 1 }).emit("str"),
              p.lit("$$").emit("esc"),
              p.lit("$/").emit("esc"),
              p.seq("${", p.balanced("{", "}", { skip: groovyBraceSkip })).emit("var"),
              p.seq("$", p.char(cs.identStart), p.span(cs.identCont)).emit("var"),
              p.seq(p.notLook("/$"), p.char(cs.of("$/"))).emit("str"),
            ),
          ),
          p.opt(p.lit("/$").emit("str")),
        ),
      ),
      lit(["++", "--"], "oper"),
      lit(CODE_OPER.filter((op) => op !== "/"), "oper", { trans: g.push(operand) }),
      lit("{", "punct", { trans: g.push(braces) }),
      lit(["(", "["], "punct", { trans: g.push(parens) }),
      lit([",", ";", ":"], "punct", { trans: g.push(operand) }),
    ];
  },
  words: {
    keywords:
      "abstract as assert break case catch class const continue def default do else enum extends final finally for goto if implements import in instanceof interface native new non-sealed package private protected public return static strictfp super switch synchronized this throw throws transient try var volatile while",
    softKeywords: "permits record sealed trait yield",
    softKeywordKeepBefore: "(",
    types:
      "boolean byte char double float int long short void Boolean Byte Character Double Float Integer Long Short String Object List Map Set Closure Range",
    constants: "true false null",
    typeAfter:
      "class interface trait enum record extends implements new instanceof",
    typeParams: "<>",
  },
  comments: { line: "//", block: ["/*", "*/"] },
  strings: [
    strSpec('"').withTriple().escape(groovyEsc).extraRules(groovyInterp),
    strSpec("'").withTriple().escape(groovyEsc),
  ],
  numberSuffix: p.char(cs.of("iIlLgGfFdD")),
  sigils: { prefixes: "@" },
});

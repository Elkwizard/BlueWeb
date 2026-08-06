source .env

node "$GRAMMAR_PARSER_ROOT/compileGrammar.js" grammar/blue.grammar grammar/parse.js
echo "export { AST, parse };" >> grammar/parse.js

node "$GRAMMAR_PARSER_ROOT/compileGrammar.js" grammar/fact.grammar grammar/parseFact.js
echo "export { AST, parse };" >> grammar/parseFact.js
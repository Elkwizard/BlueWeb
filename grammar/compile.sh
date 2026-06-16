node "G:/My Drive/Desktop/GrammarParser/GrammarParser/compileGrammar.js" grammar/blue.grammar grammar/parse.js
echo "export { AST, parse };" >> grammar/parse.js

node "G:/My Drive/Desktop/GrammarParser/GrammarParser/compileGrammar.js" grammar/fact.grammar grammar/parseFact.js
echo "export { AST, parse };" >> grammar/parseFact.js
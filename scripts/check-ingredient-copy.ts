import { validateIngredientDefinitions } from "../lib/catalog/ingredient-rules";
import { dictionaryIngredients } from "../lib/catalog/ingredient-dictionary";
validateIngredientDefinitions();
console.log("Ingredient rule and explanation copy checks passed.");
console.log("Dictionary explanations checked:", dictionaryIngredients.length);

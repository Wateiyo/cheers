from flask import Flask, jsonify, request
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

# In-memory storage for recipes (for demo - use database in production)
recipes = []

@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({"status": "healthy", "message": "Cheers API is running!"})

@app.route('/api/recipes', methods=['GET'])
def get_recipes():
    """Get all saved recipes"""
    return jsonify({"recipes": recipes})

@app.route('/api/recipes', methods=['POST'])
def save_recipe():
    """Save a new recipe"""
    data = request.json
    recipe = {
        "id": len(recipes) + 1,
        "drinkName": data.get('drinkName'),
        "baseLiquor": data.get('baseLiquor'),
        "glassType": data.get('glassType'),
        "ingredients": data.get('ingredients'),
        "instructions": data.get('instructions')
    }
    recipes.append(recipe)
    return jsonify({"message": "Recipe saved!", "recipe": recipe}), 201

@app.route('/api/recipes/<int:recipe_id>', methods=['DELETE'])
def delete_recipe(recipe_id):
    """Delete a recipe"""
    global recipes
    recipes = [r for r in recipes if r['id'] != recipe_id]
    return jsonify({"message": "Recipe deleted!"})

if __name__ == '__main__':
    app.run(debug=True, port=5000)
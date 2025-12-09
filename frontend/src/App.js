import React, { useState, useRef, useEffect } from 'react';
import './App.css';

const colorThemes = {
  gin: { background: '#1a4d4d', accent: '#2d7070', text: '#ffffff' },
  vodka: { background: '#1a3d5c', accent: '#2d5f8c', text: '#ffffff' },
  whiskey: { background: '#d97706', accent: '#f59e0b', text: '#ffffff' },
  rum: { background: '#ec4899', accent: '#f472b6', text: '#ffffff' },
  tequila: { background: '#84cc16', accent: '#a3e635', text: '#ffffff' },
  mocktail: { background: '#7c3aed', accent: '#8b5cf6', text: '#ffffff' }
};

function App() {
  const [drinkName, setDrinkName] = useState('Paper Plane');
  const [baseLiquor, setBaseLiquor] = useState('gin');
  const [glassType, setGlassType] = useState('coupe');
  const [ingredients, setIngredients] = useState([
    '20 ml bourbon',
    '20 ml Aperol',
    '20 ml Amaro Nonino',
    '20 ml fresh lemon juice'
  ]);
  const [instructions, setInstructions] = useState(
    '1. Fill a cocktail shaker with ice.\n2. Add the bourbon, Aperol, Amaro Nonino, and lemon juice to the shaker.\n3. Shake well for about 15 seconds or until the shaker is well chilled.\n4. Strain the mixture into a chilled glass.\n5. Serve and enjoy!'
  );
  
  const canvasRef = useRef(null);

  const addIngredient = () => {
    setIngredients([...ingredients, '']);
  };

  const removeIngredient = (index) => {
    if (ingredients.length > 1) {
      setIngredients(ingredients.filter((_, i) => i !== index));
    }
  };

  const updateIngredient = (index, value) => {
    const newIngredients = [...ingredients];
    newIngredients[index] = value;
    setIngredients(newIngredients);
  };

  const generateCard = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const theme = colorThemes[baseLiquor];

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw background
    ctx.fillStyle = theme.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw subtle pattern
    ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    for (let i = 0; i < canvas.width; i += 40) {
      for (let j = 0; j < canvas.height; j += 40) {
        ctx.fillRect(i, j, 20, 20);
      }
    }

    // Draw drink name
    ctx.fillStyle = theme.text;
    ctx.font = 'bold 72px Playfair Display, serif';
    ctx.textAlign = 'left';
    ctx.fillText(drinkName, 80, 150);

    // Draw "Cheers!" logo
    ctx.font = 'italic bold 48px Playfair Display, serif';
    ctx.textAlign = 'right';
    ctx.fillText('Cheers!', canvas.width - 80, 130);

    // Draw glass illustration
    drawGlass(ctx, glassType, 300, 450, theme);

    // Draw "Ingredients" header
    ctx.font = 'bold 36px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Ingredients', 680, 280);

    // Draw ingredients list
    ctx.font = '28px Inter, sans-serif';
    let yPos = 340;
    ingredients.filter(ing => ing.trim()).forEach(ingredient => {
      ctx.fillText(`• ${ingredient}`, 680, yPos);
      yPos += 45;
    });

    // Draw "Instructions" header
    ctx.font = 'bold 36px Inter, sans-serif';
    ctx.fillText('Instructions', 1150, 280);

    // Draw instructions
    ctx.font = '26px Inter, sans-serif';
    const instructionLines = instructions.split('\n').filter(line => line.trim());
    yPos = 340;
    instructionLines.forEach(line => {
      const wrapped = wrapText(ctx, line, 500);
      wrapped.forEach(wrappedLine => {
        ctx.fillText(wrappedLine, 1150, yPos);
        yPos += 40;
      });
    });

    // Draw website URL
    ctx.font = '24px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillText('www.cheerstothat.co', canvas.width / 2, canvas.height - 60);

    // Draw bottle icon
    drawBottleIcon(ctx, canvas.width - 120, canvas.height - 140, theme);
  };

  const drawGlass = (ctx, type, x, y, theme) => {
    ctx.save();
    ctx.translate(x, y);

    switch(type) {
      case 'coupe':
        // Bowl
        ctx.fillStyle = '#ff8c42';
        ctx.beginPath();
        ctx.ellipse(0, -80, 120, 50, 0, 0, Math.PI * 2);
        ctx.fill();
        // Liquid
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.ellipse(0, -90, 110, 45, 0, 0, Math.PI * 2);
        ctx.fill();
        // Stem
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-8, -30, 16, 90);
        // Base
        ctx.beginPath();
        ctx.ellipse(0, 60, 60, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        // Highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.beginPath();
        ctx.ellipse(-50, -100, 30, 15, -0.3, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'martini':
        // V-shape bowl
        ctx.fillStyle = '#ff8c42';
        ctx.beginPath();
        ctx.moveTo(-100, -120);
        ctx.lineTo(0, 20);
        ctx.lineTo(100, -120);
        ctx.closePath();
        ctx.fill();
        // Liquid
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.moveTo(-90, -120);
        ctx.lineTo(0, 10);
        ctx.lineTo(90, -120);
        ctx.closePath();
        ctx.fill();
        // Stem
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-8, 20, 16, 80);
        // Base
        ctx.beginPath();
        ctx.ellipse(0, 100, 60, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        break;

      case 'rocks':
        // Glass body
        ctx.fillStyle = '#ff8c42';
        ctx.beginPath();
        ctx.moveTo(-80, -80);
        ctx.lineTo(80, -80);
        ctx.lineTo(90, 80);
        ctx.lineTo(-90, 80);
        ctx.closePath();
        ctx.fill();
        // Liquid
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.moveTo(-75, -50);
        ctx.lineTo(75, -50);
        ctx.lineTo(85, 70);
        ctx.lineTo(-85, 70);
        ctx.closePath();
        ctx.fill();
        // Ice cube
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.fillRect(-30, -20, 40, 40);
        // Highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.fillRect(-70, -70, 30, 60);
        break;

      case 'highball':
        // Glass body
        ctx.fillStyle = '#ff8c42';
        ctx.fillRect(-60, -120, 120, 200);
        // Liquid
        ctx.fillStyle = '#d97706';
        ctx.fillRect(-55, -80, 110, 150);
        // Ice cubes
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.fillRect(-40, -60, 35, 35);
        ctx.fillRect(10, -40, 35, 35);
        ctx.fillRect(-30, 0, 35, 35);
        // Highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.fillRect(-50, -110, 20, 80);
        break;
    }

    ctx.restore();
  };

  const drawBottleIcon = (ctx, x, y, theme) => {
    ctx.save();
    ctx.translate(x, y);
    // Bottle body
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.fillRect(-15, 0, 30, 60);
    // Bottle neck
    ctx.fillRect(-8, -15, 16, 15);
    // Bottle cap
    ctx.fillRect(-10, -20, 20, 5);
    // Label
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(-12, 20, 24, 20);
    ctx.restore();
  };

  const wrapText = (ctx, text, maxWidth) => {
    const words = text.split(' ');
    const lines = [];
    let currentLine = '';

    words.forEach(word => {
      const testLine = currentLine + (currentLine ? ' ' : '') + word;
      const metrics = ctx.measureText(testLine);

      if (metrics.width > maxWidth && currentLine !== '') {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    });

    if (currentLine) {
      lines.push(currentLine);
    }

    return lines;
  };

  const downloadCard = () => {
    const canvas = canvasRef.current;
    const filename = `${drinkName.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_recipe_card.png`;
    
    canvas.toBlob(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    }, 'image/png', 1.0);
  };

  useEffect(() => {
    generateCard();
  }, [drinkName, baseLiquor, glassType, ingredients, instructions]);

  return (
    <div className="App">
      <header className="header">
        <h1>🍸 Cocktail Recipe Card Generator</h1>
        <p>Create beautiful recipe cards instantly</p>
      </header>

      <div className="main-content">
        <div className="form-section">
          <h2>Recipe Details</h2>

          <div className="form-group">
            <label>Drink Name</label>
            <input
              type="text"
              value={drinkName}
              onChange={(e) => setDrinkName(e.target.value)}
              placeholder="e.g., Paper Plane"
            />
          </div>

          <div className="form-group">
            <label>Base Liquor (Sets Color Theme)</label>
            <select value={baseLiquor} onChange={(e) => setBaseLiquor(e.target.value)}>
              <option value="gin">Gin (Teal/Green)</option>
              <option value="vodka">Vodka (Blue)</option>
              <option value="whiskey">Whiskey/Bourbon (Orange/Gold)</option>
              <option value="rum">Rum (Pink/Coral)</option>
              <option value="tequila">Tequila (Yellow/Lime)</option>
              <option value="mocktail">Mocktail (Purple/Lavender)</option>
            </select>
          </div>

          <div className="form-group">
            <label>Glass Type</label>
            <div className="glass-options">
              {['coupe', 'martini', 'rocks', 'highball'].map(glass => (
                <div
                  key={glass}
                  className={`glass-option ${glassType === glass ? 'selected' : ''}`}
                  onClick={() => setGlassType(glass)}
                >
                  {glass === 'coupe' && '🍸 Coupe'}
                  {glass === 'martini' && '🍸 Martini'}
                  {glass === 'rocks' && '🥃 Rocks'}
                  {glass === 'highball' && '🍹 Highball'}
                </div>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label>Ingredients</label>
            {ingredients.map((ingredient, index) => (
              <div key={index} className="ingredient-item">
                <input
                  type="text"
                  value={ingredient}
                  onChange={(e) => updateIngredient(index, e.target.value)}
                  placeholder="e.g., 20 ml bourbon"
                />
                <button className="remove-btn" onClick={() => removeIngredient(index)}>✕</button>
              </div>
            ))}
            <button className="add-btn" onClick={addIngredient}>+ Add Ingredient</button>
          </div>

          <div className="form-group">
            <label>Instructions (one per line)</label>
            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              rows="6"
              placeholder="1. Fill a cocktail shaker with ice.&#10;2. Add ingredients..."
            />
          </div>
        </div>

        <div className="preview-section">
          <h2>Preview</h2>
          <div className="canvas-container">
            <canvas ref={canvasRef} width="1920" height="1080" />
          </div>
          <button className="download-btn" onClick={downloadCard}>
            📥 Download Card (PNG)
          </button>
        </div>
      </div>
    </div>
  );
}

export default App;
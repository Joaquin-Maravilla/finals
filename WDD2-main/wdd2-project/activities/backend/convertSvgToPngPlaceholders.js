import dotenv from 'dotenv';
import connectDB from './config/db.js';
import Product from './models/Product.js';
import fs from 'fs';
import path from 'path';

dotenv.config();

// tiny 300x450 placeholder PNG (single-color) base64
// This is a simple generated PNG (solid gray) encoded in base64.
const PLACEHOLDER_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAASwAAAEYCAYAAABv7b9UAAAACXBIWXMAAAsTAAALEwEAmpwYAAAB8ElEQVR4nO3TMQ0AAAjDMO5fNHIJB4rSA+0wQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAL4Ak0YAAc4R0XIAAAAASUVORK5CYII=';

async function run() {
  try {
    await connectDB();
    console.log('Connected to DB');

    const uploadDir = path.join(process.cwd(), 'uploads');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

    const products = await Product.find();
    let updated = 0;
    for (const p of products) {
      // create png filename based on slug or name
      const slug = p.slug || p.name.toLowerCase().replace(/\s+/g, '-');
      const pngName = `${slug}.png`;
      const pngPath = path.join(uploadDir, pngName);

      // write placeholder PNG if missing
      if (!fs.existsSync(pngPath)) {
        const buf = Buffer.from(PLACEHOLDER_BASE64, 'base64');
        fs.writeFileSync(pngPath, buf);
        console.log('Wrote', pngName);
      }

      // update product.image to png path if needed
      const newImagePath = `/uploads/${pngName}`;
      if (p.image !== newImagePath) {
        p.image = newImagePath;
        await p.save();
        updated++;
        console.log('Updated product image for', p.name);
      }
    }

    console.log(`Done. Products updated: ${updated}`);
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

run();

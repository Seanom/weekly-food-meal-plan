# weekly-food-meal-plan
A weekly food meal plan

## Running it

```
npm install
npm run dev
```

This starts the app (Vite, http://localhost:5173) and a small recipe server on `127.0.0.1:8787`. The app works without the server, but the Recipe box can then only show the built-in cards.

## Importing recipes

Open **Recipe box**, choose **Import from links**, and paste one recipe link per line. Recipes from HelloFresh, Gousto, Morrisons, Tesco and most other recipe sites work. Each imported recipe keeps:

- its photo, downloaded to this computer
- prep, cook and total time, servings, difficulty and description
- nutrition per serving, allergens and utensils where the site gives them
- a flag on its photo for the source (HelloFresh, Gousto, Tesco, Morrisons, or the site name)

Paste the link to a list of recipes, such as `https://groceries.morrisons.com/recipes`, and you can tick which of the recipes on it to import.

Every imported recipe can be edited (**Edit**), including the photo, the source flag and the times. **Reset to imported** puts it back as it was imported. Importing the same link again does nothing unless you choose **Import again**.

If a site refuses the server (Tesco answers with 403), open the recipe in your browser, view the page source, and paste it under **Paste the page source instead**.

### Where things are saved

Recipes are saved in `data/recipes.json` and photos in `data/images/`. `data/` is not committed. Set `RECIPE_DATA_DIR` to keep them somewhere else, and `RECIPE_SERVER_PORT` to change the port.

### Notes

- The server only fetches public web pages, and only listens on your own computer.
- Gousto's pages are built in the browser, so its recipes are read from the same data the site uses.
- HelloFresh recipe-card PDFs cannot be imported. Use the recipe's web page.
- This is for your own use. Do not redistribute imported recipes or photos.

## Scripts

- `npm run dev`: the app and the recipe server together
- `npm run dev:web` / `npm run server`: either on its own
- `npm test`: all tests, including the server's
- `npm run build`

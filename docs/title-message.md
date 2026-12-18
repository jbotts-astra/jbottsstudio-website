# In-game title message

An authorized repository collaborator can change the animated title line without rebuilding the game.

1. Open **Actions → Deploy Astro to GitHub Pages → Run workflow**.
2. Leave the branch on **main**. Enter one line of text (up to 80 characters) and how many days it should show (1–30). Select **Run workflow**.
3. Wait for the **deploy** job to succeed. The game reads [title-message.json](https://jbotts-astra.github.io/jbottsstudio-website/title-message.json) when it opens online.

The file contains public text and a UTC expiration time. It cannot change gameplay. Don't include private information in a message.

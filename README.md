# Software Cost, for Obsidian

List the online tools your team uses in a note. The plugin shows what each one costs for that many people today, which plan that is, what they cost together, and the maker's own page the price stands on. The plugin is made by [Skip The Rest](https://skiptherest.com), a site that compares software, and the prices are ours: read from the makers' pages, each with the day it was seen.

## How to use it

Run the command **Insert a list of tools**, or write a block yourself:

````markdown
```software-cost
people: 5
- Calendly
- Pipedrive
- Zoho Books: 1
```
````

- `people: 5` counts for every tool. `Zoho Books: 1` gives one tool its own number.
- Press **Look up prices**. Press it again later to see what changed.
- When a maker has several tools, the plugin names them and you write the one you mean.
- The prices found are kept in your vault, so you see them offline too, with the day each one was seen.

It covers the [kinds of software small teams use](https://skiptherest.com/kinds): booking, CRM, help desks, invoicing, newsletters, time tracking and others. A tool that isn't there says so, and is left out of the sum. Look at the maker's page before you buy.

## Network use

Nothing is sent until you press the button. Then the plugin sends the names in the block and the number of people to [skiptherest.com](https://skiptherest.com), whose free API has the prices. Nothing else of your notes or vault is sent. There is no account, no payment and no telemetry. [Privacy](https://skiptherest.com/privacy)

## Work on it

```sh
npm install
npm run build
npm test
```

`tests/real.py` uses the plugin in a real Obsidian. GitHub runs it at every change.

Made by the people of [Skip The Rest](https://skiptherest.com), with the help of an AI agent. MIT licence.

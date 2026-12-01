# Ecommerce EDS storefront

A mobile-first commerce storefront built with Edge Delivery Services and Document Authoring.

## Commerce home page authoring

The page content is managed in Document Authoring. Build the home page from these authored sections:

1. A `hero` block with a background image, headline, short supporting copy, and primary link.
2. A `cards` block with four rows, each containing one image and a short category name. This shape is automatically decorated as a category grid; the `categories` variation can also be added explicitly.
3. A `cards products` block with product image, name, price, and a primary action per card.
4. An optional `hero promotion` block for a campaign banner.

The `/nav` document supplies the brand and navigation links (for example, Shop, Deals, About, and Help). Header search, account, and cart controls are added by the header block; author the `account`, `cart`, and `checkout` blocks at `/pages/account`, `/pages/cart`, and `/pages/checkout`. Cart, profile (including its uploaded photo), wishlist, local order history, checkout addresses, and demo sign-in state are stored in browser local storage. Demo sign-in does not verify an account or collect a password. Signing out leaves the locally stored commerce data intact. Placing an order records a local demo order; no payment is processed.

## PDP product details authoring

On each product page, author the product data as two columns in the `product-details` block, with `Field` and `Value` as the header row. Supported fields are `name`, `subtitle`, `price`, `discounted-price`, `currency` (ISO 4217 code, such as `INR`), `discount-percent`, `warranty`, `in-the-box`, and `features`. Author `features` as a bulleted list in its value cell. Add product images as `image`, `image1`, `image2`, and so on in this block; the PLP, PDP, and related-product cards load images from these authored rows, not from `query-index.json`. For example, set `price` to `129999`, `discounted-price` to `119999`, and `discount-percent` to `8`. Product identity and category-based listing filters continue to use `query-index.json`.

## Environments
- Preview: https://main--ecommerce-eds--SurenBabu02.aem.page/
- Live: https://main--ecommerce-eds--SurenBabu02.aem.live/

## Documentation

Before using the aem-boilerplate, we recommend you to go through the documentation on https://www.aem.live/docs/ and more specifically:
1. [Developer Tutorial](https://www.aem.live/developer/tutorial)
2. [The Anatomy of a Project](https://www.aem.live/developer/anatomy-of-a-project)
3. [Web Performance](https://www.aem.live/developer/keeping-it-100)
4. [Markup, Sections, Blocks, and Auto Blocking](https://www.aem.live/developer/markup-sections-blocks)

## Installation

```sh
npm i
```

## Linting

```sh
npm run lint
```

## Local development

1. Create a new repository based on the `aem-boilerplate` template
1. Add the [AEM Code Sync GitHub App](https://github.com/apps/aem-code-sync) to the repository
1. Install the [AEM CLI](https://github.com/adobe/helix-cli): `npm install -g @adobe/aem-cli`
1. Start AEM Proxy: `aem up` (opens your browser at `http://localhost:3000`)
1. Open the `ecommerce-eds` directory in your favorite IDE and start coding :)

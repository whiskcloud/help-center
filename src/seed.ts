//purity:shell
import type { Sql } from "postgres";
import { render } from "./markdown.js";

type SeedArticle = Readonly<{ title: string; slug: string; summary: string; body: string; team?: boolean; views: number; yes: number; no: number }>;
type SeedCategory = Readonly<{ slug: string; name: string; description: string; icon: string; articles: readonly SeedArticle[] }>;

const categories: readonly SeedCategory[] = [
  {
    slug: "getting-started",
    name: "Getting started",
    description: "Open a trade account and find your way around.",
    icon: "rocket",
    articles: [
      {
        title: "Open a trade account",
        slug: "open-a-trade-account",
        summary: "Apply online in five minutes and order the same day.",
        views: 412,
        yes: 38,
        no: 3,
        body: `A trade account gets you trade prices, monthly invoicing and delivery to the job site.

## What you need

- Your EIN (federal tax ID)
- A contact for accounts (we send invoices here)
- One trade reference, such as another supplier you buy from

## Apply

1. Go to **summitsupply.example.com/apply** and choose **Trade account**.
2. Fill in your business details and your accounts contact.
3. Add your trade reference and accept the terms.
4. We check your details, usually within one business day, and email you when your account is open.

> [!TIP]
> You can place your first order while we check your application. We hold it and send it the moment your account opens.

## After you're approved

You get a sign-in for the trade portal, your price list, and a credit limit. See [Payment terms and invoices](/a/payment-terms-and-invoices) for how billing works.`,
      },
      {
        title: "Sign in to the trade portal",
        slug: "sign-in-to-the-trade-portal",
        summary: "Use the code we email you. No password to remember.",
        views: 288,
        yes: 21,
        no: 6,
        body: `The trade portal is where you order, track deliveries and download invoices.

## Sign in

1. Open **portal.summitsupply.example.com**.
2. Enter the email address on your trade account.
3. We email you a six-digit code. Enter it and you're in.

> [!NOTE]
> The code works for ten minutes. If it has expired, ask for a new one on the same screen.

## Add someone from your team

An account owner can invite staff under **Settings → People**. Each person signs in with their own email, so you can see who placed which order.

## Didn't get the code?

- Check your spam or junk folder for mail from **portal@summitsupply.example.com**.
- Make sure you used the email on your account. If you're not sure which one that is, [contact us](/contact).`,
      },
      {
        title: "Who to contact",
        slug: "who-to-contact",
        summary: "The right team for orders, accounts and technical questions.",
        views: 196,
        yes: 17,
        no: 1,
        body: `We're open **7:30 am to 5 pm Eastern, Monday through Friday**, and **8 am to noon on Saturday**.

| Question | Team | Best way |
|---|---|---|
| Orders and stock | Sales desk | 1-800-555-0142 or the trade portal |
| Deliveries | Dispatch | 1-800-555-0142, option 2 |
| Invoices and payments | Accounts | accounts@summitsupply.example.com |
| Product and installation | Technical | [Send us a message](/contact) |

> [!TIP]
> Have your account number and order number ready. They're on every invoice and packing slip.`,
      },
    ],
  },
  {
    slug: "ordering",
    name: "Ordering",
    description: "Place, change and cancel orders.",
    icon: "cart",
    articles: [
      {
        title: "Place an order online",
        slug: "place-an-order-online",
        summary: "Order from the trade portal and see your prices as you go.",
        views: 534,
        yes: 51,
        no: 4,
        body: `The trade portal shows your own prices and live stock for every branch.

## Place an order

1. Sign in to the trade portal.
2. Search for a product by name, code or your own part number.
3. Choose a quantity and press **Add to order**.
4. When you're done, open **Your order**, choose delivery or pickup, and add a job site address and a purchase order number if you use them.
5. Press **Place order**. You get an email confirmation straight away.

## Ordering for a job

Give the order a **job name**. It appears on the packing slip and the invoice, which makes it easy to charge the materials to the right job.

> [!TIP]
> Order the same things often? Open a past order and press **Order again**.

## Cut-off times

Orders placed before **2 pm** go out the next business day in most areas. See [Delivery times by region](/a/delivery-times-by-region).`,
      },
      {
        title: "Order by email or phone",
        slug: "order-by-email-or-phone",
        summary: "Send us a list or a photo of a quote, and we'll do the rest.",
        views: 241,
        yes: 19,
        no: 2,
        body: `If the portal isn't handy, email **orders@summitsupply.example.com** or call the sales desk at **1-800-555-0142**.

## What to include

- Your account number
- Product codes and quantities (a photo of a list or a quote is fine)
- Delivery address and the date you need it
- Your purchase order number, if you use them

We reply with a confirmation and the expected delivery date. If anything is out of stock, we suggest the closest match before we send it.

> [!WARNING]
> Orders emailed after 2 pm are processed the next business day.`,
      },
      {
        title: "Minimum order and free freight",
        slug: "minimum-order-and-free-freight",
        summary: "No minimum order. Freight is free over $350 before tax.",
        views: 377,
        yes: 26,
        no: 9,
        body: `There's no minimum order.

| Order value (before tax) | Freight |
|---|---|
| Under $350 | $18.50 per delivery |
| $350 and over | Free |
| Rural delivery | Add $12 |
| Pickup from a branch | Always free |

Freight-free applies to one delivery to one address. Orders split across addresses are charged per address under $350.

> [!NOTE]
> Large or heavy items such as bathtubs and shower pans may have a freight charge whatever the order value. We tell you before we send them.`,
      },
      {
        title: "Change or cancel an order",
        slug: "change-or-cancel-an-order",
        summary: "Change anything until it's picked, usually the same day.",
        views: 302,
        yes: 24,
        no: 7,
        body: `You can change or cancel an order until our warehouse starts picking it. That's usually by 4 pm on the day you ordered.

## In the trade portal

1. Open **Orders** and choose the order.
2. Press **Change** to change quantities, the address or the date, or **Cancel order**.

If the buttons aren't there, picking has started. Call the sales desk at **1-800-555-0142** and we'll do what we can.

## After it's delivered

Send things back as a return. See [Return an item](/a/return-an-item).`,
      },
    ],
  },
  {
    slug: "delivery",
    name: "Delivery",
    description: "When it arrives and what to do if it doesn't.",
    icon: "truck",
    articles: [
      {
        title: "Delivery times by region",
        slug: "delivery-times-by-region",
        summary: "Next business day for most of the East Coast.",
        views: 489,
        yes: 33,
        no: 11,
        body: `Orders placed before **2 pm** on a business day:

| Region | Delivery |
|---|---|
| New York, Newark, Philadelphia | Next business day |
| Boston, Hartford, Providence | Next business day |
| Baltimore, Washington, Richmond | Next business day |
| Rest of the East Coast | 1 to 2 business days |
| Midwest and South | 2 to 3 business days |
| Rural delivery | Add 1 business day |

## Delivering to a job site

Add the job site address and a contact phone number. The driver calls if they can't find anyone. Without a signature, they leave the delivery in the safest spot they can find and take a photo.

> [!TIP]
> Need it by a set time? Ask the sales desk about a dedicated delivery. It costs more, but it's there when you need it.`,
      },
      {
        title: "Track your delivery",
        slug: "track-your-delivery",
        summary: "Follow the truck from our door to yours.",
        views: 356,
        yes: 29,
        no: 5,
        body: `When your order leaves the warehouse, we email you a tracking link.

You can also find it in the trade portal under **Orders**: each order shows its status and the carrier's tracking link.

## What the statuses mean

- **Picking**: the warehouse is putting your order together.
- **Shipped**: it's with the carrier.
- **Out for delivery**: it's on the truck today.
- **Delivered**: signed for or left safely, with a photo.

> [!NOTE]
> Tracking can take a couple of hours to appear after it ships.`,
      },
      {
        title: "Damaged or missing items",
        slug: "damaged-or-missing-items",
        summary: "Tell us within 48 hours and we'll replace it.",
        views: 214,
        yes: 18,
        no: 4,
        body: `Check every delivery when it arrives.

## If something is damaged

1. Take photos of the damage and the packaging, before you move anything if you can.
2. Note the damage on the driver's device or packing slip.
3. [Send us a message](/contact) within **48 hours** with your order number and the photos.

We send a replacement straight away and settle it with the carrier ourselves.

## If something is missing

Check the packing slip first: items on back order are marked **B/O** and come separately. If something else is missing, tell us within 48 hours.

> [!WARNING]
> We can't accept damage claims after the item has been installed.`,
      },
    ],
  },
  {
    slug: "returns-and-warranty",
    name: "Returns & warranty",
    description: "Send things back, and what's covered.",
    icon: "returns",
    articles: [
      {
        title: "Return an item",
        slug: "return-an-item",
        summary: "Unused stock in its packaging, within 30 days.",
        views: 398,
        yes: 30,
        no: 8,
        body: `You can return unused stock in its original packaging within **30 days** of delivery.

## Start a return

1. In the trade portal, open **Orders**, choose the order and press **Return items**.
2. Choose the items and a reason.
3. Drop them at any branch, or choose **Pickup** and we'll pick them up with your next delivery.

We credit your account once the items are back and checked, usually within two business days.

## What we can't take back

- Special orders and items cut to length
- Anything installed or used
- Items without their packaging

See [Restocking fees](/a/restocking-fees) for returns after 30 days.`,
      },
      {
        title: "Warranty claims",
        slug: "warranty-claims",
        summary: "Most faucets have a 10-year warranty on parts.",
        views: 233,
        yes: 16,
        no: 6,
        body: `Most of what we sell is covered by the manufacturer's warranty.

| Product | Warranty |
|---|---|
| Faucets and showers (parts) | 10 years |
| Cartridges and valves | 5 years |
| Finishes (chrome, black, brushed) | 3 years |
| Water heaters | 6 to 12 years, by model |

## Make a claim

1. [Send us a message](/contact) with the product code, the order or invoice number, and photos or a short video of the fault.
2. We check it with the manufacturer, usually within three business days.
3. We send a replacement part, or a whole product if the part can't be fixed.

> [!IMPORTANT]
> Warranty covers faults, not wear or damage from installation, cleaning products or hard water. Keep the installer's details: the manufacturer may ask for them.`,
      },
      {
        title: "Restocking fees",
        slug: "restocking-fees",
        summary: "Free within 30 days. 15% after that, up to 90 days.",
        views: 141,
        yes: 9,
        no: 5,
        body: `| When you return it | Fee |
|---|---|
| Within 30 days | None |
| 31 to 90 days | 15% of the price |
| After 90 days | We can't take it back |

Faulty items and our mistakes are never charged a fee.`,
      },
    ],
  },
  {
    slug: "account-and-billing",
    name: "Account & billing",
    description: "Invoices, payments and your prices.",
    icon: "card",
    articles: [
      {
        title: "Payment terms and invoices",
        slug: "payment-terms-and-invoices",
        summary: "Pay by the 20th of the month after you buy.",
        views: 318,
        yes: 27,
        no: 3,
        body: `Trade accounts pay on the **20th of the month** after the invoice.

## Where to find invoices

Every invoice is emailed to your accounts contact and kept in the trade portal under **Invoices**, where you can download a PDF or a statement for any month.

## Ways to pay

- **ACH bank transfer** to the account on your invoice, with your account number as the reference
- **Autopay** from your bank account on the 20th: ask accounts for the form
- **Card** in the trade portal (a 1.5% fee applies)

> [!WARNING]
> Accounts more than 30 days overdue are put on hold until they're paid.`,
      },
      {
        title: "Your trade prices",
        slug: "your-trade-prices",
        summary: "How your prices are set and how to get a price list.",
        views: 207,
        yes: 12,
        no: 7,
        body: `Your prices depend on your account's price level, set from what you buy in a year. The trade portal always shows your own price.

## Get a price list

Download it from the trade portal under **Account → Price list**, as a spreadsheet or a PDF. It updates the moment prices change.

## Price changes

Manufacturers usually change prices on **April 1** and **October 1**. We email you a list of what's changing a month before.`,
      },
    ],
  },
  {
    slug: "products-and-installation",
    name: "Products & installation",
    description: "Installation guides, specs and spare parts.",
    icon: "wrench",
    articles: [
      {
        title: "Install a faucet",
        slug: "install-a-faucet",
        summary: "A bathroom or kitchen faucet, step by step.",
        views: 467,
        yes: 44,
        no: 6,
        body: `> [!IMPORTANT]
> Check your local plumbing code first. Some cities require a licensed plumber for any work on the water supply.

## Before you start

- Check the faucet suits your water pressure. See [Water pressure guide](/a/water-pressure-guide).
- Turn off the water at the shutoff valves under the sink (or the main shutoff), and open a faucet to release the pressure.

## Install the faucet

1. Screw the supply lines into the base of the faucet, hand tight, then a quarter turn with a wrench.
2. Feed the supply lines through the hole and seat the faucet on its gasket.
3. From underneath, fit the mounting plate and tighten the nut until the faucet doesn't turn.
4. Connect the supply lines to the shutoff valves: hot on the left, cold on the right.
5. Turn the water on slowly and check every joint for drips.
6. Run hot and cold for a minute to flush the lines.

## If the flow is weak

Unscrew the aerator at the spout and rinse it. New pipes often leave grit in it.`,
      },
      {
        title: "Water pressure guide",
        slug: "water-pressure-guide",
        summary: "Which faucets suit city water, well water and low pressure.",
        views: 283,
        yes: 25,
        no: 2,
        body: `Faucets are made for a range of water pressure. A faucet made for city water pressure gives a trickle on a low-pressure system.

| System | Pressure | Look for |
|---|---|---|
| City water | 45 to 80 psi | Any faucet |
| Well water | 30 to 50 psi | Any faucet |
| Low pressure (older homes, upper floors) | Under 30 psi | Faucets marked **LP** with a large cartridge |

> [!TIP]
> Not sure what you have? Screw a pressure gauge onto an outdoor hose bib and open the valve. On a well, the pressure tank in the basement or garage has a gauge of its own.

Some faucets come with a flow restrictor. Take it out on a low-pressure system to get the full flow.`,
      },
      {
        title: "Order spare parts",
        slug: "order-spare-parts",
        summary: "Cartridges, aerators and handles for anything we sell.",
        views: 158,
        yes: 13,
        no: 2,
        body: `We stock spare parts for every faucet and shower we sell.

1. Find the product code: it's on the box, the invoice, or under the faucet body.
2. Search for it in the trade portal and open **Spare parts**.
3. Order the part like any other item.

If you can't find the code, send us a photo of the faucet and the part through [our contact form](/contact).`,
      },
    ],
  },
  {
    slug: "team-handbook",
    name: "Team handbook",
    description: "For our own staff.",
    icon: "shield",
    articles: [
      {
        title: "Handling a warranty claim",
        slug: "handling-a-warranty-claim",
        summary: "The steps the sales desk follows. Team only.",
        team: true,
        views: 64,
        yes: 8,
        no: 0,
        body: `Customers see [Warranty claims](/a/warranty-claims). This is what happens on our side.

1. Log the claim in the ERP under **Service → Warranty**, against the original invoice.
2. Check the photos or video. If the fault is clear, send a replacement part the same day.
3. If it isn't clear, email the manufacturer's rep with the photos and the claim number.
4. Credit the customer once the manufacturer approves it, and close the claim.

> [!NOTE]
> Claims over $500 need a manager's approval before we send a whole product.`,
      },
    ],
  },
];

const searches: ReadonlyArray<readonly [string, number, number]> = [
  ["delivery", 4, 38],
  ["return", 3, 27],
  ["invoice", 2, 22],
  ["freight", 2, 19],
  ["warranty", 3, 17],
  ["faucet install", 2, 15],
  ["pressure", 2, 12],
  ["after hours pickup", 0, 9],
  ["gas fitting", 0, 7],
  ["credit limit increase", 0, 6],
  ["apple pay", 0, 4],
];

const sampleMessages = [
  { name: "Sarah Mitchell", email: "sarah@example.com", subject: "Back order on 3 bathroom faucets", body: "Hi team, the packing slip for order 48213 shows three of the Hudson bathroom faucets on back order. Any idea when they'll land? The job finishes Thursday.", article: "damaged-or-missing-items", hoursAgo: 3 },
  { name: "James Carter", email: "james@example.com", subject: "Price list in Excel", body: "Can I get our price list as a spreadsheet? The PDF doesn't paste into our quoting tool.", article: "your-trade-prices", hoursAgo: 26 },
  { name: "Emily Brooks", email: "emily@example.com", subject: "Warranty: dripping shower valve", body: "Shower valve installed last year is dripping from the outlet. Video attached to the email I sent. Invoice 21877.", article: "warranty-claims", hoursAgo: 52 },
];

const comments: ReadonlyArray<readonly [string, boolean, string]> = [
  ["delivery-times-by-region", false, "Does next day include Saturday?"],
  ["minimum-order-and-free-freight", false, "What about Martha's Vineyard?"],
  ["install-a-faucet", true, "Clear steps, thanks."],
  ["change-or-cancel-an-order", false, "No Change button on my order."],
];

export const seed = async (sql: Sql, opts: { activity?: boolean } = {}): Promise<boolean> => {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from categories`;
  if (n) return false;
  await sql.begin(async (tx) => {
    await tx`update settings set site_name = 'Summit Supply', greeting = 'How can we help?', contact_on = true where id = 1`;
    for (const [ci, c] of categories.entries()) {
      const [{ id }] = await tx<{ id: number }[]>`insert into categories (slug, name, description, icon, position)
        values (${c.slug}, ${c.name}, ${c.description}, ${c.icon}, ${ci}) returning id`;
      for (const [ai, a] of c.articles.entries()) {
        const days = 3 + ((ci * 7 + ai * 5) % 40);
        await tx`insert into articles (category_id, slug, title, summary, body, body_text, status, visibility, position, author_name,
                   views, helpful_yes, helpful_no, created_at, updated_at, published_at)
          values (${id}, ${a.slug}, ${a.title}, ${a.summary}, ${a.body}, ${render(a.body).text}, 'published', ${a.team ? "team" : "public"}, ${ai},
                  'Summit Supply', ${opts.activity ? a.views : 0}, ${opts.activity ? a.yes : 0}, ${opts.activity ? a.no : 0},
                  now() - make_interval(days => ${days + 20}), now() - make_interval(days => ${days}), now() - make_interval(days => ${days + 20}))`;
      }
    }
    if (!opts.activity) return;
    await tx`insert into article_views (article_id, day, n)
      select a.id, (current_date - d)::date,
             greatest(0, round(a.views / 30.0 * (case when extract(isodow from current_date - d) in (6, 7) then 0.45 else 1.2 end) * (0.75 + ((a.id * 7 + d * 13) % 10) / 20.0)))::int
      from articles a, generate_series(0, 29) d`;
    await tx`insert into feedback (article_id, helpful, created_at)
      select a.id, g <= a.helpful_yes, now() - make_interval(hours => (a.id * 31 + g * 53) % 720)
      from articles a, generate_series(1, a.helpful_yes + a.helpful_no) g`;
    for (const [q, results, count] of searches)
      await tx`insert into searches (query, results, created_at)
        select ${q}, ${results}, now() - make_interval(hours => (g * 17) % 700) from generate_series(1, ${count}) g`;
    for (const [slug, helpful, comment] of comments)
      await tx`insert into feedback (article_id, helpful, comment, created_at) select id, ${helpful}, ${comment}, now() - interval '2 days' from articles where slug = ${slug}`;
    for (const m of sampleMessages)
      await tx`insert into messages (name, email, subject, body, article_id, created_at)
        values (${m.name}, ${m.email}, ${m.subject}, ${m.body}, (select id from articles where slug = ${m.article}), now() - make_interval(hours => ${m.hoursAgo}))`;
  });
  return true;
};

interface FAQItem {
  question: string;
  answer: string;
}

// Cloud allowances match the backend billing defaults and billing settings.
const pricingFaqItems: FAQItem[] = [
  {
    question: "What counts as a paid seat?",
    answer:
      "Every Pro workspace member counts, including the owner and read-only members. Invitations count after the person joins. Each workspace has a one-seat minimum. Agents never need a seat: their work counts as API calls and AI credits. Guests are guest seats, at $6 USD a month."
  },
  {
    question: "What are guests?",
    answer:
      "People outside your team, such as clients or freelancers. They see only the collections you give them, and they can read, comment or edit as their role allows. Each active guest is a guest seat at $6 USD a month. Guests without activity for 30 days are deactivated and stop counting, unless you turn this off."
  },
  {
    question: "Is the allowance per workspace?",
    answer:
      "Yes. It resets each calendar month. On Pro, each seat adds 150,000 API calls and 15,000 AI credits to a pool shared across the workspace, about 1,500 AI answers per seat. Extra usage costs $1 USD per 50,000 API calls or 5,000 AI credits. Free stops at its limits until the reset or an upgrade."
  },
  {
    question: "How far do AI credits go?",
    answer:
      "An answer costs 10 credits and a search 1. Free covers about 500 answers a month, and each Pro seat adds about 1,500. For self-hosting, configure search and AI services."
  },
  {
    question: "Is there an annual plan or a free trial?",
    answer: "No. Pro is billed monthly. Try the editor without an account, or start on Free."
  },
  {
    question: "What happens if I cancel?",
    answer:
      "At the end of the billing period, the workspace moves to Free. Your content stays. Pending invitations are removed, and automatic versions older than 7 days are deleted."
  },
  {
    question: "Can I cap my spending?",
    answer: "Yes. Set a spending limit, and extra usage stops there."
  },
  {
    question: "Is self-hosting free for commercial use?",
    answer:
      "Yes. The AGPL allows commercial use. If you change the code and offer it as a service, you must share your changes."
  }
];

const homeFaqItems: FAQItem[] = [
  {
    question: "Can I move my existing docs in?",
    answer:
      "Yes, for Markdown and MDX: GitHub Sync brings in a repository and keeps it in sync. Content from other tools, such as Notion, needs a short script with the SDK."
  },
  {
    question: "Can I get my content out?",
    answer:
      "Yes. GitHub Sync writes Markdown or MDX to your repository, and the API exports any entry as Markdown, MDX, or HTML."
  },
  {
    question: "Where is my data stored?",
    answer:
      "In the United States. The database runs on Render, and files are on Cloudflare. Host Andesine yourself to choose the location."
  },
  {
    question: "Does it work offline?",
    answer:
      "Yes. The app keeps a copy of your workspace in the browser, so you can keep writing offline. Changes sync when you're back."
  },
  {
    question: "Can I try it without an account?",
    answer: "Yes. Write a draft in your browser, with no sign-up."
  }
];

const faqStructuredData = (items: FAQItem[]) => ({
  "@type": "FAQPage",
  "mainEntity": items.map((item) => ({
    "@type": "Question",
    "name": item.question,
    "acceptedAnswer": { "@type": "Answer", "text": item.answer.replaceAll("`", "") }
  }))
});

export { faqStructuredData, type FAQItem, homeFaqItems, pricingFaqItems };

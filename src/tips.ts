// Pro tips for friends. Plain advice, written to be true and honest: no promises of a job.

export interface Tip {
  title: string;
  body: string;
  /** Words to paste into an AI assistant such as Claude. Square brackets mark what the person replaces. */
  prompt?: string;
}

export interface TipGroup {
  id: string;
  title: string;
  intro: string;
  tips: Tip[];
}

export const TIP_GROUPS: TipGroup[] = [
  {
    id: "cv",
    title: "Make your CV fit the job",
    intro: "Employers read a CV for about ten seconds. Make those seconds count.",
    tips: [
      {
        title: "Change your CV a little for every job",
        body: "Keep one main CV. For each job, change the short summary at the top and the skills list so they use the same words as the advert. It takes about ten minutes, and an AI assistant such as Claude can do the first draft for you.",
        prompt: "Here is a job advert and my CV. Rewrite my summary and skills so they fit this job. Use only things that are true in my CV and do not invent experience. Then tell me what the advert asks for that my CV does not show.\n\nJOB ADVERT:\n[paste the advert]\n\nMY CV:\n[paste your CV]",
      },
      {
        title: "Use a plain one-column layout",
        body: "Many companies use software that reads CVs before a person does. Plain layouts survive it. Pictures, tables, columns and text boxes often get scrambled. Use clear headings such as Summary, Experience, Skills and Education, and save as a PDF unless the advert asks for Word.",
      },
      {
        title: "Keep it to one page when you can",
        body: "If you have under five years of experience, one page is enough. Put the most relevant things first and cut anything that does not help with this job.",
      },
      {
        title: "Show results with real numbers",
        body: "\"Answered about 60 customer chats a day\" tells more than \"good at customer service\". Only use numbers you can explain if someone asks.",
      },
      {
        title: "No job experience yet? Show what you have made or done",
        body: "Small projects, volunteering, courses you finished and things you built all count. Add a link where someone can see the work, such as a portfolio or a GitHub page.",
      },
      {
        title: "Use a plain file name and a normal email address",
        body: "Name the file Firstname-Lastname-CV.pdf, not \"CV final 2 (1).pdf\". Use an email address that is just your name. In many countries employers do not expect a photo, age or marital status on a CV, so leaving them off is normal.",
      },
    ],
  },
  {
    id: "apply",
    title: "Apply well",
    intro: "A good application is short, specific and early.",
    tips: [
      {
        title: "Apply in the first days",
        body: "Popular jobs get hundreds of applications quickly. Ajar shows when each job was posted, so start with the newest ones.",
      },
      {
        title: "Read the whole advert before you apply",
        body: "Look for what is required and what is only nice to have. Many people apply when they meet most of the list, not all of it. If a requirement rules you out clearly, such as a licence or a country you cannot work from, save your time.",
      },
      {
        title: "Write a note of three sentences",
        body: "Say who you are, why this job, and one thing you did that proves you can do it. Short notes get read.",
        prompt: "Write a three-sentence application note for this job. Say who I am, why I want this job, and one true example from my CV. Keep it plain and friendly, with no big claims.\n\nJOB ADVERT:\n[paste the advert]\n\nMY CV:\n[paste your CV]",
      },
      {
        title: "Ask early how and in what currency you will be paid",
        body: "Some employers can pay into a Nigerian bank account and some need a payment service. Check that the way you would be paid works for you before you accept anything.",
      },
      {
        title: "Check the time zone",
        body: "Some remote jobs need you online during certain hours. If the advert names a time zone, work out what time that is in Nigeria before you apply.",
      },
      {
        title: "Follow up once",
        body: "If the advert gives a contact and a week has passed, one polite short message is fine. After that, move on to the next job.",
      },
    ],
  },
  {
    id: "safe",
    title: "Stay safe",
    intro: "Most jobs are real. A few are scams, and they follow patterns.",
    tips: [
      {
        title: "A real employer never asks you to pay",
        body: "No fee to apply, no fee for training, no fee for equipment or a \"starter kit\". If someone asks for money, stop.",
      },
      {
        title: "Never share a recovery phrase, password or code",
        body: "No hiring process needs your wallet recovery phrase, an account password or a one-time code sent to your phone.",
      },
      {
        title: "Be careful with cheques and \"buy equipment first\" offers",
        body: "A common scam sends you money and asks you to send some back or to buy equipment. The first payment later fails and you lose your own money.",
      },
      {
        title: "Be careful when the whole interview happens in chat",
        body: "A hiring process that happens only in Telegram or WhatsApp, with no company email, no website and no names you can check, is a warning sign. Look the company up before you share ID or bank details.",
      },
    ],
  },
  {
    id: "skills",
    title: "Turn a skill into income",
    intro: "A hands-on skill can earn money without a job advert. Start small and be honest about what you can do.",
    tips: [
      {
        title: "Learn one skill, then sell it to people you know",
        body: "Pick one skill from the Learn page, such as baking, sewing, design or phone repair. Make five things, take clear photos, and offer them to friends and family first. Their reviews and referrals are your first proof.",
      },
      {
        title: "Show your work on WhatsApp and Instagram",
        body: "Post your photos with a price and how to order. A WhatsApp Business account lets you add a catalogue and quick replies. Reply fast and keep your word on delivery dates.",
      },
      {
        title: "Say your price before you start",
        body: "Write down what you will make, the price, the deposit and the delivery date. A clear note protects you and the customer, and it avoids arguments later.",
        prompt: "Help me write a short, friendly price list and order message for my [skill, for example cake baking]. My prices are [prices]. I need [deposit] before I start and I deliver in [days].",
      },
    ],
  },
  {
    id: "ai",
    title: "Use AI well",
    intro: "An AI assistant is a good helper and a bad boss. You are the one who has to explain the CV.",
    tips: [
      {
        title: "Read every line it writes",
        body: "AI can add things you never did. Delete anything untrue. You must be able to explain every line of your CV in an interview.",
      },
      {
        title: "Ask it to explain the advert",
        body: "If an advert is full of words you do not know, ask for a plain explanation and a list of what to learn.",
        prompt: "Explain this job advert in plain words. What would I do every day, which skills matter most, and which words do I need to learn?\n\nJOB ADVERT:\n[paste the advert]",
      },
      {
        title: "Practise the interview",
        body: "Ask the assistant to play the interviewer, one question at a time, then tell you what to improve. Say your answers out loud too.",
        prompt: "Act as the interviewer for this job. Ask me one question at a time and wait for my answer. After each answer, tell me what was good and what to improve.\n\nJOB ADVERT:\n[paste the advert]",
      },
      {
        title: "Keep private details out of the chat",
        body: "Do not paste ID numbers, passwords, bank details or recovery phrases into any AI chat.",
      },
    ],
  },
];

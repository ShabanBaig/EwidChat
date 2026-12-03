# User guide

[Back to the main page](../README.md)

![The EwidChat screen](images/chat-light.png)

## Log in

Enter the app password and select **Unlock**. **Show** lets you see what you typed. This is not your AI key. There is no username.

## Add documents

Drop PDF files on **Add your PDFs**, or click it to choose files.

- Each file can be up to **40 MB** and **800 pages**.
- One question can use up to **20 files**, **2,000 pages** and about **5 million characters** in total. Very large text can also reach the 8 MB request limit.
- Password-protected PDFs must be unlocked first.
- Scanned pages are pictures. Run OCR (text recognition) on them first.

**View** opens a document. **×** removes it and starts a new chat.

PDF files are cleared when you reload the page.

## Ask a question

Type your question and press **Enter**. Use **Shift + Enter** for a new line. **Stop** cancels a running question.

You get better answers when you name the subject, the group and the time period. For example: "How many leave days do full-time staff get in 2026?"

## Read the answer

| You see | Meaning |
|---|---|
| Statements with **file · page** buttons | These statements passed the source checks. Click a button to see the quote on the page |
| **I don't know the rest** or **This answer may be incomplete** | Only part of the question could be answered |
| **I don't know** | No supported answer was found in what was read. The message says why |

Under each answer, EwidChat says how much it read. For a large library it searches first and reads the closest passages, so "I don't know" means it wasn't found in those passages. Try the wording your document would use.

**Always check important answers on the source page.** AI can misread a real quote.

## Use your voice

| You want | What to do |
|---|---|
| Speak one question | Select the **microphone**, speak, check the words in the box, then select **Ask**. Select the microphone again to finish early |
| Hear one answer | Select **Listen** under it. Select **Stop reading** to stop |
| Talk back and forth | Select **Start voice chat**. Speak. The app asks your question, reads the answer and its source, then listens again |
| Skip the reading in voice chat | Select the **microphone** |
| End voice chat | Select **End voice chat**, or say **stop** or **goodbye** (English words) |

The first time on each page load, select **Allow voice**. Your browser may also ask to use the microphone.

**Choose the language** you will speak under **Voice language**. The list has English, Urdu, Hindi, Arabic, Spanish, French, German, Portuguese and Chinese. What works depends on your browser and device. If there is no reading voice for a language, the answer stays on screen. Some app phrases, such as "I don't know" and the source, are read in English, and screen text is in English.

In voice chat your question is sent **without a check first**. Look at the question on screen: voice recognition can hear words wrongly. Follow-up questions work like typed ones.

Voice chat ends after two silences, on a problem, or when you leave the tab, select **New chat** or **Lock**, or add files. The app doesn't listen while it is reading. A question already being answered keeps going; select **Stop** to cancel it.

**Browsers:** voice questions need speech recognition. Chrome and Safari support it, with limits. Firefox has it switched off by default. It may not work in Edge or other browsers. **Listen** needs only speech output. The microphone needs `https://`, or `localhost` on your own computer.

**Privacy:** EwidChat's server receives the question as text, not your recording. But your **browser** may send your speech to an online service to turn it into text, and some reading voices are online, so answer text may be sent to them. The owner can switch voice off with `VOICE=false`.

## Other buttons

- **Copy:** copies the answer and its page references
- **New chat:** clears the conversation and keeps your documents
- **Lock:** returns to the password screen (shown when a password is set)

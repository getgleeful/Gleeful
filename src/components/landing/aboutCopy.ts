import { NOUN } from "./copy";

/** Copy for /about. Checked by hand against the repo (no test pins it yet): say only what runs today. This page is static, so it never claims the AI is on. */
export const ABOUT_STEPS = [
  { title: "Your child asks", body: "Type a question in their own words. With a grown-up's OK they can speak it instead. Science, maths, reading, history and the world." },
  { title: `The ${NOUN} answers`, body: `The ${NOUN} replies in the 3D classroom and can show a pretend picture on the board. Pictures are made to help, so they can be wrong.` },
  { title: "Your child explores", body: "In the demo lesson they tap things, drag a rock to spin it, answer questions and get a hint when they are stuck." },
  { title: "You see what stuck", body: "The parent view separates answers given with help from answers given later, alone. In this early version it is saved on the device you used." },
];

export const ABOUT_TRUST = [
  { title: "No child accounts", body: "Parents own every child profile. We ask for a nickname and a grade, never a surname, school or birth date." },
  { title: "We don't record audio", body: "We keep no recordings or transcripts of what your child says. If the mic is on, your browser's own speech service turns speech into text. Typing works instead." },
  { title: "Progress that isn't inflated", body: "A right answer after a hint is never shown as learned. Only a later answer with no hints counts." },
  { title: `A ${NOUN} on rails`, body: `The ${NOUN} can only do approved things in worlds we built. It can't open links or browse the web.` },
];

export const ABOUT_STATUS = "Early access. When it is switched on, the Ask box on the home page is an AI tutor, with 3 free tries. The demo lesson is scripted. Payments are not switched on yet, and nothing is charged.";

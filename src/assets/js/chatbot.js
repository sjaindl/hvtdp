// Flowise chatbot: https://docs.flowiseai.com/using-flowise/embed (web.js is copied from npm flowise-embed, see angular.json "assets").
// Colors follow the design ("Redesign / Chatbot (Dark) / …" frames); the widget is set up again when the theme changes.
import Chatbot from './flowise/web.js';

// Same values as the Tailwind config (pink, navy, dark-*).
const COLORS = {
  light: {
    window: '#ffffff',
    botMessage: '#eef0ff',
    botText: '#1e2939',
    input: '#ffffff',
    inputText: '#101828',
    muted: '#6a7282',
    tooltip: '#101828',
    tooltipText: '#ffffff',
    prompt: '#fdf2f8',
    promptText: '#c6005c',
    promptBorder: '#fccee8',
  },
  dark: {
    window: '#141a3f',
    botMessage: '#222a5c',
    botText: '#dfe2f7',
    input: '#222a5c',
    inputText: '#f1f2ff',
    muted: '#b4b9dc',
    tooltip: '#222a5c',
    tooltipText: '#f1f2ff',
    prompt: '#3a1534',
    promptText: '#fda5d5',
    promptBorder: 'rgb(244 114 182 / 0.25)',
  },
};
const PINK = '#e60076';
const NAVY = '#000080';

const isDark = () => document.documentElement.classList.contains('dark');

/** Safe-area inset in px (notch, home indicator); the page runs edge to edge with viewport-fit=cover. */
function safeAreaInset(side) {
  const probe = document.createElement('div');
  probe.style.cssText = `position: fixed; visibility: hidden; padding-left: env(safe-area-inset-${side})`;
  document.body.appendChild(probe);
  const inset = parseFloat(getComputedStyle(probe).paddingLeft) || 0;
  probe.remove();
  return inset;
}

function init() {
  const c = COLORS[isDark() ? 'dark' : 'light'];
  Chatbot.init({
    chatflowid: '3d0fc477-d898-4a7d-8474-67348965eb28',
    //apiHost: "https://flowise-hv-tdp-chatbot.onrender.com/",
    apiHost: 'https://www.hvtdpstainz.at/flowise',
    chatflowConfig: {
      // "sessionId": "123",
      returnSourceDocuments: true,
    },
    observersConfig: {
      // User input has changed
      observeUserInput: (userInput) => {
        //console.log({ userInput });
      },
      // The bot message stack has changed
      observeMessages: (messages) => {
        console.log({ messages });
      },
      // The bot loading signal changed
      observeLoading: (loading) => {
        console.log({ loading });
      },
    },
    theme: {
      button: {
        backgroundColor: PINK,
        // Measured once at start-up: the button keeps clear of the notch in the orientation the page loads in.
        right: 20 + safeAreaInset('right'),
        bottom: 20 + safeAreaInset('bottom'),
        size: 48,
        dragAndDrop: true,
        iconColor: 'white',
        customIconSrc: 'assets/images/chat_launcher.svg',
        autoWindowOpen: {
          autoOpen: false,
          openDelay: 2,
          autoOpenOnMobile: false,
        },
      },
      tooltip: {
        showTooltip: false,
        tooltipMessage: 'Hey Sportsfreund 👋!',
        tooltipBackgroundColor: c.tooltip,
        tooltipTextColor: c.tooltipText,
        tooltipFontSize: 16,
      },
      // disclaimer: {
      //     title: 'Disclaimer',
      //     message: "By using this chatbot, you agree to the <a target=\"_blank\" href=\"https://flowiseai.com/terms\">Terms & Condition</a>",
      //     textColor: 'black',
      //     buttonColor: '#3b82f6',
      //     buttonText: 'Start Chatting',
      //     buttonTextColor: 'white',
      //     blurredBackgroundColor: 'rgba(0, 0, 0, 0.4)',
      //     backgroundColor: 'white'
      // },
      // Starter prompts have no color options; they are the only clickable host bubbles.
      customCSS: `.chatbot-host-bubble[style*='cursor: pointer'] {
        background-color: ${c.prompt} !important;
        color: ${c.promptText} !important;
        border: 1px solid ${c.promptBorder};
        font-weight: 600;
      }`,
      chatWindow: {
        showTitle: true,
        showAgentMessages: true,
        title: 'HV TDP Assistant',
        titleAvatarSrc: 'https://www.hvtdpstainz.at/assets/images/chat_logo.png',
        titleBackgroundColor: NAVY,
        titleTextColor: '#ffffff',
        welcomeMessage:
          'Hallo Sportsfreund! Ich bin der HV TDP Assistant und beantworte dir gerne alle Fragen rund um den HV TDP Stainz!',
        errorMessage: 'Hoppla, da ist wohl ein Fehler aufgetreten!',
        backgroundColor: c.window,
        backgroundImage: '',
        height: 700,
        width: 400,
        fontSize: 16,
        starterPrompts: [
          'Wann wurde der HV TDP gegründet?',
          'Welche 5 Spieler haben die meisten Trainings?',
        ],
        starterPromptFontSize: 15,
        clearChatOnReload: false,
        sourceDocsTitle: 'Sources:',
        renderHTML: true,
        botMessage: {
          backgroundColor: c.botMessage,
          textColor: c.botText,
          showAvatar: true,
          avatarSrc: 'https://www.hvtdpstainz.at/assets/images/chatbot.png',
        },
        userMessage: {
          backgroundColor: PINK,
          textColor: '#ffffff',
          showAvatar: true,
          avatarSrc: 'https://www.hvtdpstainz.at/assets/images/chat_user.png',
        },
        textInput: {
          placeholder: 'Stelle deine Frage',
          backgroundColor: c.input,
          textColor: c.inputText,
          sendButtonColor: PINK,
          maxChars: 250,
          maxCharsWarningMessage:
            'Du hast das Textlimit überschritten. Bitte gib maximal 250 Zeichen ein.',
          autoFocus: true,
          sendMessageSound: true,
          sendSoundLocation: 'send_message.mp3',
          receiveMessageSound: true,
          receiveSoundLocation: 'receive_message.mp3',
        },
        feedback: {
          color: c.botText,
        },
        dateTimeToggle: {
          date: true,
          time: true,
        },
        footer: {
          textColor: c.muted,
          text: 'Powered by',
          company: 'HVTDP AI',
          companyLink: 'https://www.hvtdpstainz.at',
        },
      },
    },
  });
}

init();

// ThemeService toggles the `dark` class on <html>. init() replaces the widget; the chat history
// survives (clearChatOnReload: false).
let dark = isDark();
new MutationObserver(() => {
  if (isDark() !== dark) {
    dark = isDark();
    init();
  }
}).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

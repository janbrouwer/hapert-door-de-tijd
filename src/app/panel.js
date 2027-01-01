// Opens and closes the panel Weergave, and remembers on a large screen that it was closed.
import { $, phone } from './page.js';
import { closeCard } from '../stories/open-card.js';
import { setNow } from '../view/now-tab.js';

/** On the phone there is one sheet at a time: opening the panel closes the open card, and the other way round (openCard and showCard). */
export const setPanel = (open) => {
  $('panel').hidden = !open;
  $('settings').setAttribute('aria-expanded', open);
  if (open && phone.matches) {
    closeCard();
    setNow(null);
  }
}; // on the phone the panel hides the tab Nu
// On a large screen the panel is open, unless you closed it there before. That is all we remember
export const largeScreen = matchMedia('(min-width: 1000px) and (min-height: 600px)');
export const closedBefore = () => {
  try {
    return localStorage.getItem('hapert-view-panel') === 'closed';
  } catch {
    return false;
  }
};
/** The user opens or closes it, with the button or Escape. */
export const choosePanel = (open) => {
  setPanel(open);
  if (largeScreen.matches)
    try {
      localStorage.setItem('hapert-view-panel', open ? 'open' : 'closed');
    } catch {
      /* then do not remember */
    }
};
$('settings').onclick = () => choosePanel($('panel').hidden);

import { addTexts, language } from '@questarc/ui/shared/texts';

/**
 * The texts of content/i18n that name the host the screens were written
 * for: Super Productivity's task list, its reminders and the place its
 * data lives. In the app QuestArc makes the tasks, a task is ticked off
 * on Today, there is no reminder on a task, and the data stays on the
 * device (#201), so these keys are replaced after `useLanguage`
 * (main.ts). Placeholders stay as in the originals
 * (test/host-texts.test.ts). The other texts that name Super
 * Productivity (pausing or ending a repeat there, "Schedule Task",
 * ui.error.not-running, ui.error.failed) describe features the app does
 * not have yet and are left as they are.
 */
export const hostTexts: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  en: {
    'ui.card.hint': 'Tick off the task on Today as usual.',
    'ui.anchor.today.open': 'Today: still open. Tick off the task on Today as usual.',
    'ui.card.smaller':
      'You started smaller on {date}. The larger step waits for you. Tick off the task on Today as usual.',
    'ui.settings.data.text':
      'QuestArc keeps your habits and your choices (journeys, accepted stages, answers) on this device only. Export a backup under Data to keep a copy.',
    'ui.welcome.how':
      'QuestArc makes one small recurring task for each step and shows what grows from it.',
    'ui.home.empty.text':
      'QuestArc starts from a moment that already exists in your day, like getting up or lunch. A journey adds one small step to it, as a small task on Today.',
    'ui.setup.reminder':
      'Would a reminder at the time of your moment help for the first weeks? QuestArc sends none itself. You could set an alarm on your phone for your moment.',
    'ui.setup.reminder-at':
      'Would a reminder at {time} help for the first weeks? QuestArc sends none itself. You could set an alarm on your phone for it.',
    'ui.banner.reminder':
      'Would a reminder at the time of your moment help for the first weeks? You could set an alarm on your phone for it.',
    'ui.banner.reminder-at':
      'Would a reminder at {time} help for the first weeks? You could set an alarm on your phone for it.',
    'ui.motivates.reminders':
      'QuestArc sends no notifications. For the first weeks of a step it asks once whether a reminder would help; an alarm on your phone is yours to set and to turn off.',
    'ui.settings.data.confirm':
      'This removes your journeys, accepted stages and answers on this device. Your tasks stay. It cannot be undone.',
  },
  de: {
    'ui.card.hint': 'Die Aufgabe hakst du wie gewohnt unter Heute ab.',
    'ui.anchor.today.open': 'Heute: noch offen. Die Aufgabe hakst du wie gewohnt unter Heute ab.',
    'ui.card.smaller':
      'Du hast am {date} kleiner angefangen. Der größere Schritt wartet auf dich. Die Aufgabe hakst du wie gewohnt unter Heute ab.',
    'ui.settings.data.text':
      'QuestArc speichert deine Gewohnheiten und deine Entscheidungen (Reisen, angenommene Schritte, Antworten) nur auf diesem Gerät. Exportiere unter Daten ein Backup, um eine Kopie zu behalten.',
    'ui.welcome.how':
      'QuestArc legt für jeden Schritt eine kleine wiederkehrende Aufgabe an und zeigt, was daraus wächst.',
    'ui.home.empty.text':
      'QuestArc geht von einem Moment aus, den es in deinem Tag schon gibt, etwa dem Aufstehen oder dem Mittagessen. Eine Reise fügt ihm einen kleinen Schritt hinzu, als kleine Aufgabe unter Heute.',
    'ui.setup.reminder':
      'Würde dir in den ersten Wochen eine Erinnerung zur Zeit deines Moments helfen? QuestArc schickt selbst keine. Du könntest dir dafür einen Wecker im Handy stellen.',
    'ui.setup.reminder-at':
      'Würde dir in den ersten Wochen eine Erinnerung um {time} Uhr helfen? QuestArc schickt selbst keine. Du könntest dir dafür einen Wecker im Handy stellen.',
    'ui.banner.reminder':
      'Würde dir in den ersten Wochen eine Erinnerung zur Zeit deines Moments helfen? Du könntest dir dafür einen Wecker im Handy stellen.',
    'ui.banner.reminder-at':
      'Würde dir in den ersten Wochen eine Erinnerung um {time} Uhr helfen? Du könntest dir dafür einen Wecker im Handy stellen.',
    'ui.motivates.reminders':
      'QuestArc schickt keine Benachrichtigungen. In den ersten Wochen eines Schritts fragt es einmal, ob eine Erinnerung helfen würde; einen Wecker im Handy stellst du selbst und schaltest ihn selbst wieder ab.',
    'ui.settings.data.confirm':
      'Das entfernt deine Reisen, angenommenen Schritte und Antworten auf diesem Gerät. Deine Aufgaben bleiben. Es lässt sich nicht rückgängig machen.',
  },
};

/** Replaces the host-naming texts in the language the app speaks. */
export const applyHostTexts = (): void => addTexts(hostTexts[language()] ?? hostTexts.en ?? {});

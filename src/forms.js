// The practice forms. Each rule states what the form should do and `holds` decides it exactly. A rule listed in
// `faults` is checked by the shipped build with the faulty version instead, so every planted fault breaks one rule.
// `baseline` is an input every rule allows: a test names only the fields it changes from it.

const isAmount = (text) => /^\d+(\.\d+)?$/.test(text);
const pesewas = (text) => Math.round(Number(text) * 100);
const isWhole = (text) => /^\d+$/.test(text);
const isTime = (text) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);

const BALANCES = { 'Main wallet': 5000_00, Savings: 300_00 };
const TAKEN = ['ama', 'kofi_a', 'testqueen'];

const sendMoney = {
  id: 'send-money',
  name: 'Send money',
  submit: 'Transfer now',
  accepted: 'Transfer accepted.',
  rejected: 'Transfer rejected.',
  fields: [
    { name: 'account', label: 'Send from', options: Object.keys(BALANCES),
      hint: 'Main wallet holds GHS 5,000.00. Savings holds GHS 300.00.' },
    { name: 'phone', label: 'Phone number' },
    { name: 'amount', label: 'Amount in GHS' },
    { name: 'reference', label: 'Reference' },
  ],
  baseline: { account: 'Main wallet', phone: '0244123456', amount: '50', reference: 'Lunch' },
  rules: [
    { id: 'R1', text: 'The phone number is 10 digits and starts with 0.',
      error: 'Enter a 10-digit phone number that starts with 0.',
      holds: ({ phone }) => /^0\d{9}$/.test(phone) },
    { id: 'R2', text: 'The amount is a plain number of at least 1.00.',
      error: 'Enter an amount of at least GHS 1.00.',
      holds: ({ amount }) => isAmount(amount) && Number(amount) >= 1 },
    { id: 'R3', text: 'One transfer can be up to 2,000.00, with 2,000.00 itself allowed.',
      error: 'This is over the transfer limit.',
      holds: ({ amount }) => !isAmount(amount) || Number(amount) <= 2000 },
    { id: 'R4', text: 'The amount has at most 2 decimal places.',
      error: 'Use at most 2 decimal places.',
      holds: ({ amount }) => !isAmount(amount) || /^\d+(\.\d{1,2})?$/.test(amount) },
    { id: 'R5', text: 'The amount plus a 1% fee, rounded to the nearest pesewa, fits in the balance of the chosen account.',
      error: 'There is not enough money in this account.',
      holds: ({ account, amount }) => !isAmount(amount)
        || pesewas(amount) + Math.round(pesewas(amount) / 100) <= BALANCES[account] },
    { id: 'R6', text: 'The reference is optional, up to 20 characters, in any language, such as Ɛyɛ.',
      error: 'This reference cannot be used.',
      holds: ({ reference }) => [...reference].length <= 20 },
  ],
  faults: {
    R3: ({ amount }) => !isAmount(amount) || Number(amount) < 2000,
    R4: () => true,
    R5: ({ account, amount }) => !isAmount(amount) || pesewas(amount) <= BALANCES[account],
    R6: ({ reference }) => reference.length <= 20 && /^[\x20-\x7e]*$/.test(reference),
  },
  basicChecks: [
    { rule: 'R2', name: 'An ordinary transfer', values: {}, expect: 'accept' },
    { rule: 'R1', name: 'A phone number that is too short', values: { phone: '02441' }, expect: 'reject' },
    { rule: 'R2', name: 'No amount', values: { amount: '' }, expect: 'reject' },
    { rule: 'R3', name: 'An amount far over the limit', values: { amount: '4000' }, expect: 'reject' },
  ],
};

const createAccount = {
  id: 'create-account',
  name: 'Create account',
  submit: 'Sign up',
  accepted: 'Account accepted.',
  rejected: 'Account rejected.',
  fields: [
    { name: 'username', label: 'Username', hint: 'Already taken: ama, kofi_a, testqueen.' },
    { name: 'email', label: 'Email' },
    { name: 'age', label: 'Age' },
    { name: 'password', label: 'Password', hint: 'Practice only. Use a made-up password.' },
    { name: 'confirm', label: 'Repeat password' },
  ],
  baseline: { username: 'esi_99', email: 'esi@example.com', age: '30', password: 'harmattan7', confirm: 'harmattan7' },
  rules: [
    { id: 'R1', text: 'The username is 3 to 15 characters: unaccented letters, digits and underscores.',
      error: 'Use 3 to 15 letters, digits or underscores.',
      holds: ({ username }) => /^[A-Za-z0-9_]{3,15}$/.test(username) },
    { id: 'R2', text: 'The username is not already taken. Capital letters make no difference.',
      error: 'This username is taken.',
      holds: ({ username }) => !TAKEN.includes(username.toLowerCase()) },
    { id: 'R3', text: 'The email has a name, one @ and a domain with a dot. Tags such as esi+work@example.com are allowed.',
      error: 'Enter a complete email address.',
      holds: ({ email }) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email) },
    { id: 'R4', text: 'The age is a whole number, 18 or over.',
      error: 'You must be 18 or over.',
      holds: ({ age }) => isWhole(age) && Number(age) >= 18 },
    { id: 'R5', text: 'The password has at least 8 characters and at least one digit.',
      error: 'Use at least 8 characters with a digit.',
      holds: ({ password }) => password.length >= 8 && /\d/.test(password) },
    { id: 'R6', text: 'Both passwords match exactly, capitals included.',
      error: 'The passwords do not match.',
      holds: ({ password, confirm }) => password === confirm },
  ],
  faults: {
    R2: ({ username }) => !TAKEN.includes(username),
    R3: ({ email }) => /^[^\s@+]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email),
    R4: ({ age }) => isWhole(age) && Number(age) > 18,
    R6: ({ password, confirm }) => password.toLowerCase() === confirm.toLowerCase(),
  },
  basicChecks: [
    { rule: 'R1', name: 'An ordinary sign-up', values: {}, expect: 'accept' },
    { rule: 'R2', name: 'A username that is taken', values: { username: 'ama' }, expect: 'reject' },
    { rule: 'R4', name: 'A child', values: { age: '12' }, expect: 'reject' },
    { rule: 'R6', name: 'Two different passwords', values: { confirm: 'rainyseason8' }, expect: 'reject' },
  ],
};

const bookTable = {
  id: 'book-table',
  name: 'Book a table',
  submit: 'Confirm booking',
  accepted: 'Booking accepted.',
  rejected: 'Booking rejected.',
  fields: [
    { name: 'guest', label: 'Name' },
    { name: 'party', label: 'Number of guests' },
    { name: 'time', label: 'Time', hint: '24-hour time, such as 19:00.' },
    { name: 'phone', label: 'Phone number' },
    { name: 'notes', label: 'Notes for the kitchen' },
  ],
  baseline: { guest: 'Esi Mensah', party: '4', time: '19:00', phone: '', notes: '' },
  rules: [
    { id: 'R1', text: 'A name is required. Spaces alone do not count.',
      error: 'Enter a name.',
      holds: ({ guest }) => guest.trim() !== '' },
    { id: 'R2', text: 'The number of guests is a whole number from 1 to 12.',
      error: 'Enter 1 to 12 guests.',
      holds: ({ party }) => isWhole(party) && Number(party) >= 1 && Number(party) <= 12 },
    { id: 'R3', text: 'The time is written as HH:MM on a 24-hour clock.',
      error: 'Write the time as HH:MM.',
      holds: ({ time }) => isTime(time) },
    { id: 'R4', text: 'Bookings run from 11:00 to 21:30, both included.',
      error: 'The kitchen is closed at that time.',
      holds: ({ time }) => !isTime(time) || (time >= '11:00' && time <= '21:30') },
    { id: 'R5', text: 'A party of 8 or more must leave a phone number.',
      error: 'Leave a phone number for a large party.',
      holds: ({ party, phone }) => !isWhole(party) || Number(party) < 8 || phone.trim() !== '' },
    { id: 'R6', text: 'Notes are optional, up to 100 characters.',
      error: 'Keep the notes to 100 characters.',
      holds: ({ notes }) => [...notes].length <= 100 },
  ],
  faults: {
    R1: ({ guest }) => guest !== '',
    R2: ({ party }) => isWhole(party) && Number(party) <= 12,
    R4: ({ time }) => !isTime(time) || (time >= '11:00' && time < '21:30'),
    R5: ({ party, phone }) => !isWhole(party) || Number(party) <= 8 || phone.trim() !== '',
  },
  basicChecks: [
    { rule: 'R1', name: 'An ordinary booking', values: {}, expect: 'accept' },
    { rule: 'R1', name: 'No name', values: { guest: '' }, expect: 'reject' },
    { rule: 'R2', name: 'Far too many guests', values: { party: '40', phone: '0244123456' }, expect: 'reject' },
    { rule: 'R4', name: 'The middle of the night', values: { time: '03:00' }, expect: 'reject' },
  ],
};

export const FORMS = [sendMoney, createAccount, bookTable];

export const formById = (id) => FORMS.find((form) => form.id === id);

// The rules an input breaks: by the requirements, or as one build of the form checks them.
export const brokenRules = (form, values) => form.rules.filter((rule) => !rule.holds(values)).map((rule) => rule.id);

export function errorsOf(form, values, build) {
  const checkOf = (rule) => (build === 'shipped' && form.faults[rule.id]) || rule.holds;
  return form.rules.filter((rule) => !checkOf(rule)(values)).map(({ id, error }) => ({ rule: id, error }));
}

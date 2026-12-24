# Changelog

## 26.12.1 preview, 2026-12-26

Miserly on your phone. If you run the Docker image, open its address in your phone's browser:
Miserly now has a layout made for a phone, for adding, changing and searching transactions, your
accounts, reports, settings and the rest.

**Download:** `Miserly-preview-26.12.1-portable.zip` below for Windows 10 and 11, or the Docker
image `ghcr.io/justanothermedialab/miserly:26.12.1`. Microsoft Store users get the update from the
Store once Microsoft has checked it.

### New

- **A phone layout.** It needs the Docker image and a phone that can reach that machine. Installing
  it as an app needs HTTPS. It's been tried on Android, not yet on an iPhone. The guide has the
  steps under [On your phone](https://miserly.jamlab.in/docs/phone/).
- **A narrow window.** The Windows app can be made as narrow as a phone, and has the phone's layout
  then.
- **Undo** after changing an amount, after Update value, and after Set category.
- **Daily backups.** Miserly makes a backup of your data file once a day and keeps the last 10, in a
  folder called **backups** next to it. Settings shows when the last one was made. The guide has the
  steps for [going back to one](https://miserly.jamlab.in/docs/your-data/#backups).
- **A Blue accent** in Settings, and Windows' own accent colour first in the list.

### Better

- The monthly average in Reports leaves out the month that isn't finished.
- Within a day, the transaction you added last comes first in Recent activity, All transactions and
  To categorize.
- Miserly asks before Back, a reload or a closed tab throws away what you typed.
- A first month is no longer compared with an empty one.
- An account keeps its filter and sort when you leave it and come back, and after a reload.
- Miserly says when a transaction is dated before its account's start date, which net worth leaves
  out, and can move the start date for you.
- Miserly asks you to check a year that looks mistyped, such as 0026 or 2206.
- A filtered export has its own file name.
- Closing a shared account names the other people and their part of what is left.

### Fixed

- Sorting a long list no longer shows the wrong transactions first while the rest load.
- A date like 30 February and an amount that's too large now say what is wrong.
- Quick add's Account and Payee lists no longer open by themselves after a save.
- When the disk is completely full, Miserly still opens and shows everything. Nothing new is saved
  until there's room.
- In a small or zoomed window, or on a tablet held upright, payee and account names no longer
  disappear from the lists.
- A split can no longer start before the person joined the account, where it did nothing.
- Importing from Actual no longer replaces the usual category of payees you already had.
- Reopening an account says why it's empty and how to bring the money back.
- The close dialog's buttons no longer run past its edge.
- A password manager can tell whose password is being changed.
- A data file from a newer version is refused and left as it was, and Miserly says why when it can't
  start.
- "Update value" shows its whole amount, a report on a time before you started reads the right way
  round, and no change this month is no longer shown in green.

The Windows app is on Electron 45, and is a larger download than before.

## 26.12.0 preview, 2026-12-21

A fix for Add account. In 26.11.0, clicking any type other than Bank account in the Add account
window picked Bank account again, so only bank accounts could be added. Every type can be picked
and added now.

**Download:** `Miserly-preview-26.12.0-portable.zip` below for Windows 10 and 11, or the Docker
image `ghcr.io/justanothermedialab/miserly:26.12.0`. Microsoft Store users get the update from the
Store once Microsoft has checked it.

## 26.11.0 preview, 2026-11-27

The first public preview of Miserly, an expense and net worth tracker. Bank accounts, cards,
stocks, mutual funds, property and loans in one net worth, in the currency you choose. PPF, EPF,
NPS and lakhs and crores are built in too.

**Download:** `Miserly-preview-26.11.0-portable.zip` below for Windows 10 and 11, or the Docker
image `ghcr.io/justanothermedialab/miserly:26.11.0`. Setup steps are in the
[README](https://github.com/justanothermedialab/miserly#install-on-windows).

This is a preview: it works and has tests, but it's new. Keep a backup of your data file.

### Highlights

- **A register you type into.** Click any field to change it. Add a transaction from the
  register, or from **Add** on any page.
- **The accounts it knows:** PPF, EPF with its EPS, NPS Tier I and II, Sovereign Gold Bonds,
  fixed and recurring deposits, mutual funds, stocks, property and home loans.
- **Your investments at the value you last entered,** with what you put in, the return and a
  yearly rate.
- **One net worth** on the dashboard, in lakhs and crores or in thousands and millions.
- **Import from Actual Budget,** with a preview before anything is saved.

### Accounts and transactions

- Transfers between your accounts never count as spending and never change your net worth.
- Back-dated transactions fall into place, and the running balance follows.
- Transactions without a category wait in **To categorize** until you sort them.
- Payees remember the category you last used for them.

### Investments

- **Update value** records what a holding is worth today.
- Each holding has a chart of its value against what you put in.
- PPF shows what you've deposited this financial year.
- PPF, EPF, EPS, NPS and Sovereign Gold Bonds are always kept in rupees, whatever currency you
  total in.

### Reports

- Spending by category or by payee.
- Income against spending, with the share of income saved.
- Net worth by class over time.
- Each report has a table under the chart and a CSV export.
- Ranges from this month to all time, including this or last financial year.

### Currencies

- Choose the currency your totals add up in, and whether your year starts in January or April,
  when you set Miserly up.
- Accounts in other currencies are converted at rates you set. Transfers between currencies keep
  both amounts.

### More than one person

- One server can hold several people. Each person's accounts are private until they share them.
- A joint account counts in each holder's net worth at their share: equal parts, unless the
  owner sets the split.
- An admin adds and removes people and can reset a password, but never sees anyone else's
  accounts.

### Coming from Actual Budget

- Import Actual's export file from **Settings** or from the empty dashboard.
- In the preview, set each account's type and what each category group counts as.
- Importing a newer export adds only what's new. The latest import can be undone.

### Your data

- Miserly never reads your bank, SMS, email or statements, and sends nothing anywhere.
- On Windows, your data is one file on your computer and the app works offline.
- With Docker, it lives in a volume on your server. A new server asks for a one-time setup code
  from its log before the first login.

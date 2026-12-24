---
title: On your phone
sidebar:
  order: 4
---

Miserly has a layout made for phones. You open it in your phone's browser.

![Three phone screens: the dashboard, adding a transaction, and an account](images/phone.png)

## What you need

- Miserly running on Docker, set up as in
  [Running it on your network](install.md#running-it-on-your-network). The Windows app can't be
  opened from a phone.
- A phone that can reach that machine. At home, that's the same Wi-Fi. Away from home, it needs
  Tailscale or a VPN into your network.

Your data stays on the server, so Miserly doesn't work on the phone while it can't reach it.

## Opening it

1. On the phone, open the address you set in `ORIGIN` and sign in.
2. With HTTPS, choose **Install app** or **Add to Home screen** in the browser's menu, and Miserly
   opens like an app. Over plain HTTP the browser only adds a shortcut to the page.

It has been tried on an Android phone, but not on an iPhone yet. If you use one, please
[tell us how it goes](https://github.com/justanothermedialab/miserly/issues).

## Finding your way

- The bar at the bottom has **Dashboard**, **Accounts**, **Transactions** and **Reports**, with
  **+** in the middle to add a transaction.
- The menu at the top left has **Categories**, **Payees** and **Settings**, and is where you change
  your password or sign out.
- The magnifier at the top finds accounts, payees, categories and transactions.
- **To categorize** is at the top of **Transactions**. The number on the bar is how many are
  waiting.

## Adding a transaction

1. Tap **+** and type the amount. It starts as money out; tap **−/+** for money in.
2. Tap **Payee** and pick one, or type a new name. The payee's usual category is filled in. To move
   money between your own accounts, tap **Transfer to your own account** there.
3. Check the account and the date, then tap **Save**.

If you switch to another app before saving, what you typed is still there when you come back.

## Changing or deleting one

- Tap a transaction to change it.
- Swipe it to the left for **Duplicate** and **Delete**.
- Hold it to select it, then tap others, to set their category or delete them together.

After a delete or a changed amount, the message that appears has **Undo**.

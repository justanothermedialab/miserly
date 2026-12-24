---
title: Your data
sidebar:
  order: 13
---

Everything you type is kept in one file, `miserly.db`. Nothing in it is sent anywhere.

## Backups

While Miserly runs, it makes a backup of this file once a day and keeps the last 10. They're in a
folder called **backups**, next to `miserly.db`, with the date in each name:
`miserly-2026-12-24.db`. **Settings**, **Your data** shows when the last one was made, and says so
if today's failed.

The first is made within 15 minutes of creating your login. After that, each day's is made a few
seconds after Miserly starts, or soon after midnight if it's left open. So a backup holds
everything up to then, and not what you type later that day.

### Keep one on another disk too

These backups are on the same disk as your data. If the disk fails or the computer is lost, they go
with it. Every week or two, copy the newest file in **backups** to a USB stick, another drive or a
cloud folder. You don't have to close Miserly for this.

Copy the files in **backups**, not `miserly.db` itself, while Miserly is open: the newest changes
may not be in `miserly.db` yet.

### If Settings says today's backup failed

Miserly carries on as usual, your data file isn't touched, and the older backups stay. It tries
again every 15 minutes.

- **There isn't enough disk space:** free some. Miserly stops making backups before the disk is
  full, so there's room left to save what you type.
- **Miserly can't write to the backups folder:** check that **backups** is a folder and not a file,
  and try saving a small file in it yourself. If Windows refuses you too, right-click the folder,
  choose **Properties**, then **Security**, and allow yourself to write to it.
- **The backup was damaged:** Miserly checks each backup before keeping it, and this one didn't
  pass. If it happens again the next day, copy the whole data folder somewhere safe and
  [report it](https://github.com/justanothermedialab/miserly/issues).

## On Windows

Where the file is depends on which copy you use:

- **Miserly from the Microsoft Store:** in a folder called **Miserly data** in your user folder,
  for example `C:\Users\Asha\Miserly data\miserly.db`. Uninstalling leaves this folder alone;
  delete it yourself if you want your data gone.
- **The portable zip:** in the **data** folder next to **Miserly.exe**, for example
  `Miserly\data\miserly.db`.

**Settings**, **Your data** shows the full path, with **Copy path** and **Open folder**. The
folder also holds the window's size and place and other small files Miserly needs; leave them
be.

### Going back to a backup

Miserly makes a backup every day: see [Backups](your-data.md#backups). To go back to one:

1. Close Miserly fully (close the window; check it's gone from the taskbar).
2. Open the folder with `miserly.db` in it. Make a new folder there, called **Before** for example.
3. Move `miserly.db` into **Before**. If there is a `miserly.db-wal` or a `miserly.db-shm`, move
   those too. Don't leave them behind: they belong to the old file and would damage the backup.
4. Open the **backups** folder and copy the one you want, for example `miserly-2026-12-24.db`, to
   where `miserly.db` was.
5. Rename the copy to `miserly.db`. If Windows hides file endings and shows the name as
   **miserly-2026-12-24**, rename it to **miserly**.
6. Open Miserly and sign in with the username and password you had on that day.

Everything is as it was when that backup was made. What you typed after it is only in the old file,
so keep **Before** until you're sure.

### Moving to another computer

Close Miserly and copy `miserly.db` to the same place on the new computer (for the zip, you can
copy the whole **Miserly** folder). Open Miserly there and sign in with your usual username and
password.

### Moving between the zip and the Store copy

1. Close Miserly fully, in both copies.
2. Copy `miserly.db` from the old copy's folder into the new copy's folder, replacing the file
   there if there is one. Copy only `miserly.db`.
3. Open the new copy and sign in with your usual username and password.

## On Docker

The file is `/data/miserly.db` in the `miserly-data` volume, and the backups are in
`/data/backups`. The day in a backup's name is in UTC.

To copy the backups to the folder you're in, with Miserly running:

```sh
docker compose cp miserly:/data/backups/. ./miserly-backups
```

If you started Miserly with `docker run`, it's `docker cp miserly:/data/backups/. ./miserly-backups`.
Then keep that folder on another disk.

### Going back to a backup on Docker

1. See which there are:

   ```sh
   docker compose exec miserly ls /data/backups
   ```

2. Stop Miserly, put the one you want in place, and start it again. Change the date to yours:

   ```sh
   docker compose stop
   docker compose run --rm --entrypoint sh miserly -c 'cd /data && test -f backups/miserly-2026-12-24.db && mkdir before && mv miserly.db* before/ && cp backups/miserly-2026-12-24.db miserly.db'
   docker compose start
   ```

3. Sign in with the username and password you had on that day.

The old file is now in `/data/before`. If you do this a second time, use another name in place of
`before`: the command stops without changing anything if that folder is already there.

If you started Miserly with `docker run`, use these for step 2:

```sh
docker stop miserly
docker run --rm --volumes-from miserly --entrypoint sh ghcr.io/justanothermedialab/miserly -c 'cd /data && test -f backups/miserly-2026-12-24.db && mkdir before && mv miserly.db* before/ && cp backups/miserly-2026-12-24.db miserly.db'
docker start miserly
```

## Getting your data out

**Export** on any account's page or on **All transactions** saves those transactions as a CSV
file. The `miserly.db` file itself is a SQLite database, which any SQLite tool can open.

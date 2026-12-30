# Cubicle

A task app for small teams that looks like an office. Teammates leave sticky notes and documents on each other's desks, and everyone can see who has too much on their plate.

## What it does

- **My desk:** sticky notes on your wall, documents in your inbox tray
- **Groups:** make a group and share its 6-character invite code
- **Team floor:** see who is free and who is buried
- **Live updates:** new notes show up without refreshing

## How it is built

- Plain HTML, CSS and JavaScript, with no build step
- [Supabase](https://supabase.com) for sign-in and the database
- `schema.sql` sets up the tables and the privacy rules

The key in `config.js` is a publishable key, which is meant to be public. The rules in `schema.sql` decide who can see what. Never add a secret key to this repository.

## Status

Early test version.

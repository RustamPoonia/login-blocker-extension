# Contributing

Thanks for helping improve this project.

## Getting started

1. Fork the repository and create a branch: `git checkout -b my-change`
2. `npm install`
3. Make your change in `extension/`
4. Add or update a test under `tests/`
5. `npm test` must pass
6. Open a pull request using the template

## Guidelines

- Keep the extension free of network calls, analytics and remote code. All data stays local to the browser.
- Keep permissions minimal. Explain any new permission in your pull request.
- Plain JavaScript, no build step, so the `extension/` folder can be loaded unpacked as is.
- Never store or log typed passwords.
- Be honest in names, descriptions and UI text.

## Reporting bugs

Open an issue with your browser and version, the site (or a similar public example), and the Network tab details of the request if relevant. Remove any real credentials first.

## Security issues

See [SECURITY.md](SECURITY.md). Please do not open public issues for vulnerabilities.

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).

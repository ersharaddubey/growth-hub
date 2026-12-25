/**
 * Minimal policy documents required by some social-network developer reviews.
 * These are seeded as hidden legal routes; there is no public Pages CMS.
 */
export const DEFAULT_PAGES = [
  {
    slug: "privacy-policy",
    title: "Privacy Policy",
    metaDescription: "How {site_name} handles account details, connected social accounts, posts and media.",
    content: `## Information stored

This installation stores the account name and email, a securely hashed password, workspace settings, posts, media, connected-channel details, and the operational records needed to publish and display analytics.

## Social accounts

When you connect a social account, the network asks you to approve the permissions required by {site_name}. Access and refresh tokens are stored encrypted and used only to perform the actions you request, such as publishing or deleting posts and retrieving available post statistics. We do not ask for your social-network password and do not read private messages.

## Publishing and media

When you publish, the post text, links and selected media are sent to the social network you chose. Media files are stored in the configured local or object storage. Some networks retrieve media from a public HTTPS URL.

## Cookies

The application uses a secure session cookie to keep you signed in and a workspace preference cookie to remember the last workspace. OAuth and approval flows may use short-lived security cookies.

## Data retention and deletion

Account, workspace, post, media and connected-channel data remain in the configured MongoDB and storage until deleted by the administrator. Disconnecting a social account removes its stored credentials; where supported, the application also attempts to revoke the token with the network.

## Third-party services

The application communicates with the social networks you connect, the configured hosting/database/media-storage providers, and the configured email service for account and operational notifications. We do not sell account data or use it for advertising.

## Security

Passwords are hashed and connected-account credentials are encrypted. Keep the application secret and database credentials secure. No online system can guarantee absolute security.

## Your choices

You can update your account details, disconnect social accounts, delete posts and media, and request account/data deletion from the administrator of this installation.

## Changes

This policy may be updated when the application or its integrations change.`,
  },
  {
    slug: "terms-of-service",
    title: "Terms of Service",
    metaDescription: "Terms for using the private {site_name} social publishing application.",
    content: `## Use of the application

This is a private social-media publishing tool. Use it only with accounts and content you own or are authorised to manage.

## Connected social accounts

You are responsible for complying with the terms, developer policies, community standards and rate limits of each social network you connect. A network may reject, delay or remove a post, change its API, or revoke access at any time.

## Publishing

The application sends the content and media you select to the networks and at the times you schedule. Publishing depends on third-party APIs and network availability, so delivery at an exact time cannot be guaranteed.

## Your content

You retain rights to your posts and media. You authorise this application to store, process and send that content to the networks you select solely to provide the publishing functionality.

## Acceptable use

Do not use the application to publish unlawful, deceptive, harassing, infringing or spam content. Do not attempt to bypass network rate limits, access controls or security protections.

## Availability and liability

The application is provided for private use on an as-available basis. Back up important content and configuration. The administrator is responsible for securing the server, database, storage and application credentials.

## Changes

These terms may be updated when the application or its integrations change.`,
  },
];

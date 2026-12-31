# WP131 · Workshop confirmation design QA

## Findings

No blocking visual differences in the approved eleven-workshop layout.

- **P3 · Portrait framing.** The real photo shows more of John’s desk and background than the cropped mockup. It still fits beside the note and has no visible compression artifacts or broken edges. Keep the natural aspect ratio for email clients that ignore image cropping.
- **P3 · Phone spacing.** The phone version has more space above the workshop card and a few more two-line titles in the agenda. The date, topic and Join action remain aligned and readable. Keep the extra space for tapping the links.

## Visual comparison

Compared the approved combined design and the rendered confirmation side by side, in light mode at 390 and 600 CSS pixels of message width. Both used the same recipient, dates and time zone. Inspected a single session, two dates and a long name with an additional time zone at phone widths. All details, including date labels and icons, were legible at full size.

- **Type and layout.** Georgia headings, italic personal greeting and Arial body text follow the approved hierarchy. The first workshop remains prominent. Longer names and titles wrap inside their columns. The orange button and calendar instructions precede the signed note.
- **Colour and assets.** The cream background, warm rules, burnt orange actions and sage calendar panel match the preview. The wordmark, laptop illustration, portrait, signature and four icons are inline images. The lighter status icon is vertically aligned with the confirmation label.
- **Content and actions.** The first workshop and ten remaining rows match the approved order. The email app presents the actual calendar attachment in place of the mock attachment bar. The received HTML retained all eleven links and eight image references. A 320-pixel rendering with images replaced by alt text kept all dates and Join actions readable.

## Light and dark email clients

The dark theme uses warm charcoal, cream text, orange accents and a sage calendar panel. The primary button has white text with a calculated contrast ratio of 4.90 to 1 in dark mode and 5.76 to 1 in light mode. Dark styling targets only the monochrome artwork for inversion. John’s photo and the laptop illustration retain their original colors.

Compared the light rendering to the approved test at 390 and 600 pixels. Geometry and text stayed the same. Only the antialiased edge of the status check differed by one color level. Checked the dark HTML at 320, 390 and 600 pixels, including the alternate Outlook selector, blocked images and disabled filters. All eleven links remained present. The 320-pixel layout with images hidden had no horizontal overflow. Without filters, dark ink sits on a light backing.

These are HTML rendering checks. The earlier Gmail delivery verified the light message and its attachments. Actual dark-mode rendering in Gmail, Apple Mail and Outlook remains unverified. [Gmail handles dark mode differently across clients](https://developers.google.com/workspace/gmail/design/css#dark_theme).

## Implementation checklist

- [x] Align the confirmation check and retain a legible calendar icon on a narrow phone.
- [x] Check the first-date action, agenda, note and attachment across booking sizes.
- [x] Confirm the plain-text version, individual links and calendar survive delivery.
- [x] Check both palettes and the inline fallback with the style blocks removed.

final result: passed

import { createAction, Property } from '../ap/framework.js';
import { httpClient, HttpMethod } from '../ap/http.js';

/**
 * PART 3 — Step-settings UI on the real YouTube `search` action (26 props!).
 * Vendored 1:1 from packages/pieces/community/youtube.
 *
 * Today every one of these props renders as one flat wall of fields.
 * YOUR TASKS (metadata only — do not change names, types, or run()):
 *  1. Essential/Advanced split: add `advanced: true` to every prop that does
 *     NOT belong in the short essential form a first-time user sees.
 *     A prop is Advanced ONLY if explicitly flagged.
 *  2. Add `propertyGroups` to the action, grouping related props
 *     (display: 'section' recommended). Every prop you reference must exist,
 *     and no prop may appear in two groups.
 *  3. Polish: add `placeholder` where an example would help (e.g. regionCode),
 *     and `width: 'half'` where two short fields belong side by side.
 *  4. Write 5-10 lines in HOW-I-WORKED.md: which props you kept essential & why.
 */

export const youtubeSearchAction = createAction({
  name: 'search',
  classification: 'SEARCH',
  displayName: 'Search',
  description:
    'Search YouTube videos, channels, and playlists using the YouTube Data API search.list endpoint.',
  audience: 'both',
  aiMetadata: {
    description:
      'Runs a YouTube search.list query across videos, channels, and playlists at once or restricted to a single resource type. Video-only filters such as duration, definition, caption, event type, and location require Type to be Video, and Location must be paired with Location Radius. Read-only and idempotent.',
    idempotent: true,
  },

  // The groups hold the ESSENTIAL form and nothing else — deliberately, not by
  // omission. property-ui-selection.md §4: "Only ungrouped props honour
  // `advanced: true` — members of `tabs` and `section` groups are always
  // essential; the flag is ignored on them." So a prop cannot be both grouped and
  // advanced; putting an advanced prop in a section would silently promote it back
  // into the first-run form. Everything advanced therefore stays ungrouped.
  //
  // `section` (over `builder`) is the README's recommendation and the only display
  // that keeps an Advanced section at all: one `builder` or `footer` group would
  // disable Advanced form-wide and neutralise all 19 flags below.
  //
  // Seven essential props answer the question this action exists to answer — what
  // am I searching for, what kind of thing, sorted how, how many, how recent.
  propertyGroups: [
    {
      key: 'search',
      display: 'section',
      label: 'Search',
      icon: 'text',
      description: 'What to look for, and what kind of result to return.',
      props: ['query', 'type', 'order'],
    },
    {
      key: 'results',
      display: 'section',
      label: 'Results',
      icon: 'sliders',
      description: 'How many results to return and how strictly to filter them.',
      props: ['maxResults', 'safeSearch'],
    },
    {
      key: 'published',
      display: 'section',
      label: 'Published',
      icon: 'calendar',
      description: 'Restrict results to a publication time window.',
      props: ['publishedAfter', 'publishedBefore'],
    },
  ],

  props: {
    query: Property.ShortText({
      displayName: 'Query',
      description:
        'Search term. Supports operators like OR (`|`) and NOT (`-`) as supported by YouTube search.',
      required: false,
      // Full width: the one field nobody should have to hunt for.
      placeholder: 'activepieces tutorial | automation -shorts',
    }),
    // Essential despite being optional: nine of the props below are video-only and
    // run() throws unless Type is Video, so surfacing it in the first-run form
    // prevents that whole class of error rather than reporting it after the fact.
    type: Property.StaticDropdown({
      displayName: 'Type',
      description:
        'Restrict results to a resource type. Use "Any" to search videos, channels, and playlists.',
      required: false,
      width: 'half',
      defaultValue: 'any',
      options: {
        options: [
          { label: 'Any (video, channel, playlist)', value: 'any' },
          { label: 'Video', value: 'video' },
          { label: 'Channel', value: 'channel' },
          { label: 'Playlist', value: 'playlist' },
        ],
      },
    }),
    // The three for* flags are mutually exclusive (run() rejects more than one) and
    // each targets an owner/partner scenario a first-time user is not in.
    forContentOwner: Property.Checkbox({
      displayName: 'For Content Owner',
      description:
        'Restrict results to videos owned by the content owner set in On Behalf Of Content Owner.',
      required: false,
      advanced: true,
    }),
    forDeveloper: Property.Checkbox({
      displayName: 'For Developer',
      description: 'Restrict results to videos uploaded via your developer project.',
      required: false,
      advanced: true,
    }),
    forMine: Property.Checkbox({
      displayName: 'For Mine',
      description: 'Restrict results to videos owned by the authenticated user.',
      required: false,
      advanced: true,
    }),
    onBehalfOfContentOwner: Property.ShortText({
      displayName: 'On Behalf Of Content Owner',
      description:
        'Required when For Content Owner is enabled. Intended for YouTube CMS content partners.',
      required: false,
      advanced: true,
      placeholder: 'YouTube CMS content owner ID',
    }),
    // Advanced despite being genuinely useful: it takes an opaque channel ID that
    // this form cannot help you obtain, and the guide's first anti-pattern is
    // making users type opaque IDs. A first-run form should not require homework.
    channelId: Property.ShortText({
      displayName: 'Channel ID',
      description: 'Only return resources from this channel.',
      required: false,
      advanced: true,
      placeholder: 'UC_x5XG1OV2P6uZZ5FSM9Ttw',
    }),
    channelType: Property.StaticDropdown({
      displayName: 'Channel Type',
      description: 'Restrict channel searches to a specific channel type.',
      required: false,
      advanced: true,
      options: {
        options: [
          { label: 'Any', value: 'any' },
          { label: 'Show', value: 'show' },
        ],
      },
    }),
    order: Property.StaticDropdown({
      displayName: 'Order',
      description:
        "How to sort results. Relevance is YouTube's own ranking; Date returns newest first, which is what most \"latest videos\" automations want.",
      required: false,
      width: 'half',
      defaultValue: 'relevance',
      options: {
        options: [
          { label: 'Relevance', value: 'relevance' },
          { label: 'Date', value: 'date' },
          { label: 'Rating', value: 'rating' },
          { label: 'Title', value: 'title' },
          { label: 'Video Count', value: 'videoCount' },
          { label: 'View Count', value: 'viewCount' },
        ],
      },
    }),
    safeSearch: Property.StaticDropdown({
      displayName: 'Safe Search',
      description:
        "Whether to exclude restricted content. Moderate follows the locale's community standards, Strict removes all restricted results, None applies no filter.",
      required: false,
      width: 'half',
      defaultValue: 'moderate',
      options: {
        options: [
          { label: 'Moderate', value: 'moderate' },
          { label: 'None', value: 'none' },
          { label: 'Strict', value: 'strict' },
        ],
      },
    }),
    // Paired half-width: a date range reads as one control, not two stray fields.
    publishedAfter: Property.DateTime({
      displayName: 'Published After',
      description: 'Only include resources created at or after this datetime (RFC 3339).',
      required: false,
      width: 'half',
    }),
    publishedBefore: Property.DateTime({
      displayName: 'Published Before',
      description: 'Only include resources created before or at this datetime (RFC 3339).',
      required: false,
      width: 'half',
    }),
    maxResults: Property.Number({
      displayName: 'Max Results',
      description: 'Acceptable values are 0 to 50. Defaults to 25.',
      required: false,
      width: 'half',
      defaultValue: 25,
    }),
    // Paging mechanics, not a search choice: the token only exists once you already
    // have a response, so it can never be filled on a first run.
    pageToken: Property.ShortText({
      displayName: 'Page Token',
      description: 'Fetch a specific page of results using the nextPageToken from a previous run.',
      required: false,
      advanced: true,
      placeholder: 'CAUQAA',
    }),
    regionCode: Property.ShortText({
      displayName: 'Region Code',
      description: 'ISO 3166-1 alpha-2 country code (for example: US, DE, JP).',
      required: false,
      advanced: true,
      placeholder: 'US',
    }),
    relevanceLanguage: Property.ShortText({
      displayName: 'Relevance Language',
      description: 'ISO 639-1 language code (for example: en, es, ja, zh-Hans).',
      required: false,
      advanced: true,
      placeholder: 'en',
    }),
    topicId: Property.ShortText({
      displayName: 'Topic ID',
      description:
        'Curated Freebase topic ID to restrict results by topic (for example: /m/04rlf for Music).',
      required: false,
      advanced: true,
      placeholder: '/m/04rlf',
    }),
    // Everything from here down is video-only: run() rejects all of it unless Type
    // is Video, so none of it belongs in a form a first-time user sees before they
    // have made that choice.
    eventType: Property.StaticDropdown({
      displayName: 'Event Type (video only)',
      description:
        'Restrict results to live broadcasts by state: Completed (already ended), Live (in progress), or Upcoming (scheduled).',
      required: false,
      advanced: true,
      options: {
        options: [
          { label: 'Completed', value: 'completed' },
          { label: 'Live', value: 'live' },
          { label: 'Upcoming', value: 'upcoming' },
        ],
      },
    }),
    location: Property.ShortText({
      displayName: 'Location (video only)',
      description:
        'Latitude,longitude center point (for example: 37.42307,-122.08427). Requires Location Radius.',
      required: false,
      advanced: true,
      placeholder: '37.42307,-122.08427',
    }),
    locationRadius: Property.ShortText({
      displayName: 'Location Radius (video only)',
      description:
        'Distance from Location with unit (m, km, ft, mi), for example: 5km. Requires Location.',
      required: false,
      advanced: true,
      placeholder: '5km',
    }),
    videoCategoryId: Property.ShortText({
      displayName: 'Video Category ID (video only)',
      description: 'Restrict results to a single video category, by its numeric ID.',
      required: false,
      advanced: true,
      placeholder: '10',
    }),
    videoDuration: Property.StaticDropdown({
      displayName: 'Video Duration (video only)',
      description:
        'Restrict results by length: Short is under 4 minutes, Medium 4-20 minutes, Long over 20 minutes.',
      required: false,
      advanced: true,
      options: {
        options: [
          { label: 'Any', value: 'any' },
          { label: 'Short (<4 min)', value: 'short' },
          { label: 'Medium (4-20 min)', value: 'medium' },
          { label: 'Long (>20 min)', value: 'long' },
        ],
      },
    }),
    videoDefinition: Property.StaticDropdown({
      displayName: 'Video Definition (video only)',
      description: 'Restrict results to high-definition (720p or better) or standard-definition videos.',
      required: false,
      advanced: true,
      options: {
        options: [
          { label: 'Any', value: 'any' },
          { label: 'High Definition', value: 'high' },
          { label: 'Standard Definition', value: 'standard' },
        ],
      },
    }),
    videoEmbeddable: Property.StaticDropdown({
      displayName: 'Video Embeddable (video only)',
      description: 'Set to True to return only videos that can be embedded in a web page.',
      required: false,
      advanced: true,
      options: {
        options: [
          { label: 'Any', value: 'any' },
          { label: 'True', value: 'true' },
        ],
      },
    }),
    videoLicense: Property.StaticDropdown({
      displayName: 'Video License (video only)',
      description:
        'Restrict results by licence. Creative Commons videos may be reused with attribution; YouTube is the standard licence.',
      required: false,
      advanced: true,
      options: {
        options: [
          { label: 'Any', value: 'any' },
          { label: 'Creative Commons', value: 'creativeCommon' },
          { label: 'YouTube', value: 'youtube' },
        ],
      },
    }),
    videoCaption: Property.StaticDropdown({
      displayName: 'Video Caption (video only)',
      description:
        'Restrict results by caption availability. Closed Caption returns only captioned videos; None returns only uncaptioned ones.',
      required: false,
      advanced: true,
      options: {
        options: [
          { label: 'Any', value: 'any' },
          { label: 'Closed Caption', value: 'closedCaption' },
          { label: 'None', value: 'none' },
        ],
      },
    }),
  },
  async run(context) {
    const p = context.propsValue;
    const chosenType = p.type === 'any' || !p.type ? 'video,channel,playlist' : p.type;

    const videoOnly = [
      p.eventType, p.location, p.locationRadius, p.videoCaption, p.videoCategoryId,
      p.videoDuration, p.videoDefinition, p.videoEmbeddable, p.videoLicense,
    ];
    if (videoOnly.some(Boolean) && chosenType !== 'video') {
      throw new Error('Video-only filters require Type to be set to "Video".');
    }
    if ((p.location && !p.locationRadius) || (!p.location && p.locationRadius)) {
      throw new Error('Location and Location Radius must be provided together.');
    }
    if ([p.forContentOwner, p.forDeveloper, p.forMine].filter(Boolean).length > 1) {
      throw new Error('Only one of For Content Owner, For Developer, or For Mine can be enabled.');
    }

    const queryParams: Record<string, string> = { part: 'snippet', type: chosenType };
    const passthrough: Record<string, unknown> = {
      q: p.query, forContentOwner: p.forContentOwner, forDeveloper: p.forDeveloper,
      forMine: p.forMine, onBehalfOfContentOwner: p.onBehalfOfContentOwner,
      channelId: p.channelId, channelType: p.channelType, order: p.order,
      safeSearch: p.safeSearch, publishedAfter: p.publishedAfter,
      publishedBefore: p.publishedBefore, pageToken: p.pageToken,
      regionCode: p.regionCode, relevanceLanguage: p.relevanceLanguage,
      topicId: p.topicId, eventType: p.eventType, location: p.location,
      locationRadius: p.locationRadius, videoCategoryId: p.videoCategoryId,
      videoDuration: p.videoDuration, videoDefinition: p.videoDefinition,
      videoEmbeddable: p.videoEmbeddable, videoLicense: p.videoLicense,
      videoCaption: p.videoCaption, maxResults: p.maxResults,
    };
    for (const [k, v] of Object.entries(passthrough)) {
      if (v !== undefined && v !== null && v !== '') queryParams[k] = String(v);
    }

    const response = await httpClient.sendRequest({
      method: HttpMethod.GET,
      url: 'https://www.googleapis.com/youtube/v3/search',
      headers: { Authorization: `Bearer ${context.auth.access_token}` },
      queryParams,
    });
    return response.body;
  },
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { createDefaultState, type AnimeMetadata } from '../types';
import { createEntry } from '../domain/library';
import { saveState } from '../persistence/storage';
import { clearCatalogCache } from '../catalog/jikan';

const KEY = 'anitracker.data.v1';

const frieren: AnimeMetadata = {
  id: 'jikan:52991',
  source: 'jikan',
  sourceId: '52991',
  title: 'Sousou no Frieren',
  englishTitle: "Frieren: Beyond Journey's End",
  totalEpisodes: 28,
  score: 9.29,
  genres: ['Adventure'],
  studios: ['Madhouse'],
  format: 'TV',
  startYear: 2023,
  sourceUrl: 'https://myanimelist.net/anime/52991/Sousou_no_Frieren',
};

function seedWatchingLibrary() {
  const state = createDefaultState();
  state.animeById[frieren.id] = frieren;
  state.entriesByAnimeId[frieren.id] = {
    ...createEntry(frieren.id, 'watching'),
    episodesWatched: 3,
  };
  saveState(state);
}

function readStoredState() {
  const raw = window.localStorage.getItem(KEY);
  if (!raw) throw new Error('nothing stored');
  return JSON.parse(raw);
}

beforeEach(() => {
  window.localStorage.clear();
  clearCatalogCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App shell', () => {
  it('shows the first-use state when the library is empty', async () => {
    render(<App />);
    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading.textContent).toMatch(/your anime/i);
    expect(screen.getAllByRole('link', { name: /discover anime/i }).length).toBeGreaterThan(0);
  });

  it('increments episode progress from the dashboard and persists it', async () => {
    seedWatchingLibrary();
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole('heading', { name: /dashboard/i, level: 1 })).toBeInTheDocument();
    const bump = await screen.findByRole('button', { name: /1 ep/i });
    await user.click(bump);
    expect(readStoredState().entriesByAnimeId['jikan:52991'].episodesWatched).toBe(4);
  });

  it('survives a simulated reload with progress intact', async () => {
    seedWatchingLibrary();
    const first = render(<App />);
    expect(await screen.findByText(/3 \/ 28 episodes/)).toBeInTheDocument();
    first.unmount();

    render(<App />);
    expect(await screen.findByText(/3 \/ 28 episodes/)).toBeInTheDocument();
  });
});

describe('Discover → library flow', () => {
  const searchPayload = {
    data: [
      {
        mal_id: 52991,
        url: 'https://myanimelist.net/anime/52991/Sousou_no_Frieren',
        title: 'Sousou no Frieren',
        title_english: "Frieren: Beyond Journey's End",
        type: 'TV',
        episodes: 28,
        status: 'Finished Airing',
        score: 9.29,
        year: 2023,
        images: { webp: { large_image_url: 'https://cdn.example/frieren.jpg' } },
        genres: [{ name: 'Adventure' }],
        studios: [{ name: 'Madhouse' }],
        broadcast: { day: 'Fridays', time: '00:00', timezone: 'Asia/Tokyo' },
      },
    ],
  };

  it('searches (mocked catalog) and adds a result to the library as Plan to Watch', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => searchPayload,
    });
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    render(<App />);

    const discoverLinks = screen.getAllByRole('link', { name: /discover/i });
    await user.click(discoverLinks[0]);

    const input = await screen.findByRole('searchbox', { name: /search anime by title/i });
    await user.type(input, 'frieren');

    const addButton = await screen.findByRole(
      'button',
      { name: /add sousou no frieren to library/i },
      { timeout: 3000 },
    );
    await user.click(addButton);

    // Confirmation visible, card now marked as tracked, storage updated.
    expect((await screen.findAllByText(/in library/i)).length).toBeGreaterThan(0);
    const stored = readStoredState();
    expect(stored.entriesByAnimeId['jikan:52991'].status).toBe('planned');
    expect(stored.animeById['jikan:52991'].title).toBe('Sousou no Frieren');
  });

  it('shows a recoverable error state when the catalog fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    const user = userEvent.setup();
    render(<App />);

    const discoverLinks = screen.getAllByRole('link', { name: /discover/i });
    await user.click(discoverLinks[0]);

    const input = await screen.findByRole('searchbox', { name: /search anime by title/i });
    await user.type(input, 'frieren');

    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent(/catalog/i);
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /add manually/i }).length).toBeGreaterThan(0);
  });
});

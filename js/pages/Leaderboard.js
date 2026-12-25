import { fetchLeaderboard } from '../content.js';
import { localize } from '../util.js';

import Spinner from '../components/Spinner.js';

export default {
    components: {
        Spinner,
    },
    data: () => ({
        leaderboard: [],
        loading: true,
        selected: 0,
        err: [],
        fatalError: '',
    }),
    template: `
        <main v-if="loading">
            <Spinner></Spinner>
        </main>
        <main v-else class="page-leaderboard-container">
            <div class="page-leaderboard">
                <div class="error-container">
                    <p class="error" v-if="fatalError">
                        Leaderboard failed to load: {{ fatalError }}
                    </p>
                    <p class="error" v-if="err.length > 0">
                        Leaderboard may be incorrect, as the following levels could not be loaded: {{ err.join(', ') }}
                    </p>
                </div>
                <div class="board-container" v-if="leaderboard.length > 0">
                    <table class="board">
                        <tr v-for="(ientry, i) in leaderboard" :key="i">
                            <td class="rank">
                                <p class="type-label-lg">#{{ i + 1 }}</p>
                            </td>
                            <td class="total">
                                <p class="type-label-lg">{{ localize(ientry.total ?? 0) }}</p>
                            </td>
                            <td class="user" :class="{ 'active': selected == i }">
                                <button @click="selected = i">
                                    <span class="type-label-lg">{{ ientry.user ?? 'Unknown' }}</span>
                                </button>
                            </td>
                        </tr>
                    </table>
                </div>
                <div class="player-container" v-if="entry">
                    <div class="player">
                        <h1>#{{ selected + 1 }} {{ entry.user ?? 'Unknown' }}</h1>
                        <h3>{{ entry.total ?? 0 }}</h3>
                        <h2 v-if="verified.length > 0">Verified ({{ verified.length }})</h2>
                        <table class="table" v-if="verified.length > 0">
                            <tr v-for="(score, idx) in verified" :key="'v-' + idx">
                                <td class="rank">
                                    <p>#{{ score.rank }}</p>
                                </td>
                                <td class="level">
                                    <a class="type-label-lg" target="_blank" :href="score.link">{{ score.level }}</a>
                                </td>
                                <td class="score">
                                    <p>+{{ localize(score.score ?? 0) }}</p>
                                </td>
                            </tr>
                        </table>
                        <h2 v-if="completed.length > 0">Completed ({{ completed.length }})</h2>
                        <table class="table" v-if="completed.length > 0">
                            <tr v-for="(score, idx) in completed" :key="'c-' + idx">
                                <td class="rank">
                                    <p>#{{ score.rank }}</p>
                                </td>
                                <td class="level">
                                    <a class="type-label-lg" target="_blank" :href="score.link">{{ score.level }}</a>
                                </td>
                                <td class="score">
                                    <p>+{{ localize(score.score ?? 0) }}</p>
                                </td>
                            </tr>
                        </table>
                        <h2 v-if="progressed.length > 0">Progressed ({{ progressed.length }})</h2>
                        <table class="table" v-if="progressed.length > 0">
                            <tr v-for="(score, idx) in progressed" :key="'p-' + idx">
                                <td class="rank">
                                    <p>#{{ score.rank }}</p>
                                </td>
                                <td class="level">
                                    <a class="type-label-lg" target="_blank" :href="score.link">{{ score.percent }}% {{ score.level }}</a>
                                </td>
                                <td class="score">
                                    <p>+{{ localize(score.score ?? 0) }}</p>
                                </td>
                            </tr>
                        </table>
                    </div>
                </div>
            </div>
        </main>
    `,
    computed: {
        entry() {
            return this.leaderboard[this.selected] || null;
        },
        verified() {
            return Array.isArray(this.entry?.verified) ? this.entry.verified : [];
        },
        completed() {
            return Array.isArray(this.entry?.completed) ? this.entry.completed : [];
        },
        progressed() {
            return Array.isArray(this.entry?.progressed) ? this.entry.progressed : [];
        },
    },
    async mounted() {
        try {
            const result = await fetchLeaderboard();
            const [leaderboard, err] = Array.isArray(result) ? result : [[], []];
            this.leaderboard = Array.isArray(leaderboard) ? leaderboard : [];
            this.err = Array.isArray(err) ? err : [];
            if (this.selected >= this.leaderboard.length) {
                this.selected = 0;
            }
        } catch (e) {
            console.error('Leaderboard mounted error:', e);
            this.fatalError = e?.message || String(e);
            this.leaderboard = [];
        } finally {
            this.loading = false;
        }
    },
    methods: {
        localize,
    },
};

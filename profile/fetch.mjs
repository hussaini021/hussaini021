import fs from 'node:fs/promises';
import path from 'node:path';

const config = JSON.parse(await fs.readFile('profile/config.json', 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('No GITHUB_TOKEN found. Skipping live fetch; renderer will use sample data.');
  process.exit(0);
}

const query = `
query($login: String!) {
  user(login: $login) {
    followers { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false) {
      totalCount
      nodes {
        stargazerCount
        languages(first: 5, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node { name color }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
  }
}
`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'profile-cards-bot'
  },
  body: JSON.stringify({ query, variables: { login: config.username } })
});

const json = await res.json();
if (json.errors || !json.data?.user) {
  console.error('GitHub API error:', json.errors || json);
  process.exit(1);
}

const u = json.data.user;
const repos = u.repositories.nodes;
const totalStars = repos.reduce((sum, r) => sum + r.stargazerCount, 0);

const langMap = {};
for (const r of repos) {
  for (const edge of r.languages.edges) {
    const name = edge.node.name;
    langMap[name] = (langMap[name] || 0) + edge.size;
  }
}
const totalLangBytes = Object.values(langMap).reduce((a, b) => a + b, 0) || 1;
const languages = Object.entries(langMap)
  .map(([name, size]) => ({ name, pct: Math.round((size / totalLangBytes) * 100) }))
  .sort((a, b) => b.pct - a.pct)
  .slice(0, 6);

const days = u.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays);
let currentStreak = 0, longestStreak = 0, temp = 0;
let longestStart = '', longestEnd = '', tempStart = '';

for (const d of days) {
  if (d.contributionCount > 0) {
    if (temp === 0) tempStart = d.date;
    temp++;
    if (temp > longestStreak) {
      longestStreak = temp;
      longestStart = tempStart;
      longestEnd = d.date;
    }
  } else {
    temp = 0;
  }
}
for (let i = days.length - 1; i >= 0; i--) {
  if (days[i].contributionCount > 0) currentStreak++;
  else if (i < days.length - 1) break;
}

const output = {
  fetchedAt: new Date().toISOString(),
  stats: {
    commits: u.contributionsCollection.totalCommitContributions,
    prs: u.contributionsCollection.totalPullRequestContributions,
    issues: u.contributionsCollection.totalIssueContributions,
    stars: totalStars,
    repos: u.repositories.totalCount,
    followers: u.followers.totalCount
  },
  languages,
  streak: {
    total: u.contributionsCollection.contributionCalendar.totalContributions,
    current: currentStreak,
    longest: longestStreak,
    longestStart,
    longestEnd
  },
  calendar: days
};

await fs.mkdir(path.dirname('profile/data/github.json'), { recursive: true });
await fs.writeFile('profile/data/github.json', JSON.stringify(output, null, 2));
console.log('Saved live GitHub data to profile/data/github.json');

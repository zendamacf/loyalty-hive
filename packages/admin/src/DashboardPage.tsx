import { useEffect, useState } from "react";

import { type AdminStats, ApiError, getStats } from "./api";
import {
  ColumnChart,
  type ColumnDatum,
  formatCount,
  MeterList,
  RankedBars,
} from "./charts";

function formatWeek(weekStart: string): string {
  return new Date(`${weekStart}T00:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

function StatTile({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="stat-tile">
      <dt>{label}</dt>
      <dd className="stat-value">{value}</dd>
      {detail && <dd className="stat-detail">{detail}</dd>}
    </div>
  );
}

function Stats({ stats }: { stats: AdminStats }) {
  const { users, cards, usage, sharing } = stats;
  const weeks = (pick: (week: AdminStats["weekly"][number]) => number) =>
    stats.weekly.map(
      (week): ColumnDatum => ({
        key: week.weekStart,
        label: formatWeek(week.weekStart),
        value: pick(week),
      }),
    );

  return (
    <>
      <dl className="stat-tiles" aria-label="Totals">
        <StatTile
          label="Users"
          value={formatCount(users.total)}
          detail={`${formatCount(users.pendingDeletion)} pending deletion`}
        />
        <StatTile
          label="Active in the last 30 days"
          value={formatCount(usage.activeUsers30d)}
          detail={`${formatCount(usage.activeUsers7d)} in the last 7 days`}
        />
        <StatTile
          label="Cards"
          value={formatCount(cards.total)}
          detail={`${formatCount(cards.neverViewed)} never opened`}
        />
        <StatTile
          label="Card opens"
          value={formatCount(usage.totalViews)}
          detail="All time"
        />
        <StatTile
          label="Shares"
          value={formatCount(sharing.cardShares + sharing.accountShares)}
          detail={`${formatCount(sharing.cardShares)} individual, ${formatCount(sharing.accountShares)} account`}
        />
        <StatTile
          label="Users sharing"
          value={formatCount(sharing.usersSharing)}
          detail={`${formatCount(sharing.pendingInvites)} pending invites`}
        />
      </dl>

      <div className="chart-grid">
        <ColumnChart
          title={`Signups per week, last ${stats.weekly.length} weeks`}
          data={weeks((week) => week.signups)}
          unit="signups"
        />
        <ColumnChart
          title={`Cards added per week, last ${stats.weekly.length} weeks`}
          data={weeks((week) => week.cardsAdded)}
          unit="cards added"
        />

        <figure className="chart-card">
          <figcaption>Users</figcaption>
          <MeterList
            meters={[
              { label: "Verified email", value: users.verified },
              { label: "Have a card", value: users.withCards },
              {
                label: "Opened a card in the last 30 days",
                value: usage.activeUsers30d,
              },
              {
                label: "Opened a card in the last 7 days",
                value: usage.activeUsers7d,
              },
            ]}
            total={users.total}
            unit="users"
          />
        </figure>

        <figure className="chart-card">
          <figcaption>Cards</figcaption>
          <MeterList
            meters={[
              { label: "With a brand", value: cards.branded },
              {
                label: "Opened at least once",
                value: cards.total - cards.neverViewed,
              },
            ]}
            total={cards.total}
            unit="cards"
          />
          <h3>Top brands</h3>
          {stats.topBrands.length === 0 ? (
            <p className="empty">No branded cards.</p>
          ) : (
            <RankedBars
              items={stats.topBrands.map((brand) => ({
                key: brand.id,
                label: brand.name,
                value: brand.cards,
              }))}
              unit="cards"
            />
          )}
        </figure>
      </div>
    </>
  );
}

export function DashboardPage({
  onUnauthorized,
}: {
  onUnauthorized: () => void;
}) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getStats()
      .then((result) => {
        if (!cancelled) setStats(result);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError("Could not load the dashboard.");
      });
    return () => {
      cancelled = true;
    };
  }, [onUnauthorized]);

  return (
    <section>
      <div className="toolbar">
        <h2>Dashboard</h2>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!stats && !error && <p className="loading">Loading…</p>}

      {stats && <Stats stats={stats} />}
    </section>
  );
}

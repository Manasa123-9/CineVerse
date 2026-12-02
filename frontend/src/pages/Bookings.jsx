import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  MapPin,
  QrCode,
  RefreshCw,
  Ticket,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { Link } from "react-router-dom";

import { MoviePoster } from "../components/MovieArtwork";
import TicketModal from "../components/TicketModal";
import api, { getErrorMessage } from "../services/api";
import {
  formatPrice,
  formatShowDate,
  formatShowTime,
} from "../utils/format";
import { formatDbTimestamp } from "../utils/time";

export default function Bookings() {
  const [bookings, setBookings] = useState([]);
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [selectedTicket, setSelectedTicket] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancellingId, setCancellingId] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  async function handleRefresh() {
    setRefreshing(true);
    setError("");

    try {
      const res = await api.get("/bookings");
      setBookings(res.data.bookings || []);
      setNowMs(Date.now());
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function loadInitialBookings() {
      try {
        const res = await api.get("/bookings");
        if (active) {
          setBookings(res.data.bookings || []);
          setNowMs(Date.now());
        }
      } catch (err) {
        if (active) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadInitialBookings();
    return () => {
      active = false;
    };
  }, []);

  const counts = useMemo(() => {
    return {
      ALL: bookings.length,
      CONFIRMED: bookings.filter((b) => b.status === "CONFIRMED").length,
      CANCELLED: bookings.filter((b) => b.status === "CANCELLED").length,
    };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    if (filter === "ALL") return bookings;
    return bookings.filter((b) => b.status === filter);
  }, [bookings, filter]);

  async function handleConfirmCancellation() {
    if (!cancelTarget) return;
    const bookingId = cancelTarget.id;

    setCancellingId(bookingId);
    setError("");
    setNotice("");

    try {
      const res = await api.delete(`/bookings/${bookingId}`);
      const updated = res.data.booking;
      setBookings((prev) =>
        prev.map((item) =>
          item.id === bookingId
            ? {
                ...item,
                status: updated.status,
                cancelledAt: updated.cancelledAt,
              }
            : item
        )
      );
      setCancelTarget(null);
      setNotice(
        `Booking ${updated.reference} was cancelled and the seats have been recovered.`
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCancellingId("");
    }
  }

  return (
    <main className="bookings-page container">
      <div className="bookings-header">
        <div>
          <span className="gold-kicker">ADMISSION ARCHIVE</span>
          <h1>My Bookings</h1>
        </div>

        <button
          type="button"
          className="gold-outline-button compact-btn"
          onClick={handleRefresh}
          disabled={refreshing}
        >
          <RefreshCw size={14} className={refreshing ? "spin" : ""} />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="filters" role="tablist" aria-label="Booking status filter">
        {[
          { key: "ALL", label: `All (${counts.ALL})` },
          { key: "CONFIRMED", label: `Confirmed (${counts.CONFIRMED})` },
          { key: "CANCELLED", label: `Cancelled (${counts.CANCELLED})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={filter === tab.key}
            className={filter === tab.key ? "filter active" : "filter"}
            onClick={() => setFilter(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="info-banner" role="status">
          <CheckCircle2 size={16} />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bookings-list" aria-hidden="true">
          {Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="booking-card skeleton-booking">
              <div className="skeleton-poster small shimmer" />
              <div className="skeleton-copy">
                <div className="skeleton-line wide shimmer" />
                <div className="skeleton-line medium shimmer" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="panel empty-state">
          <Ticket size={34} className="muted-icon" />
          <h3>No bookings found</h3>
          <p>
            {filter === "ALL"
              ? "You haven't booked any screening passes yet. Explore our catalogue to select your seats."
              : `No ${filter.toLowerCase()} bookings in your archive.`}
          </p>
          <Link to="/" className="gold-button">
            Explore Movies
          </Link>
        </div>
      ) : (
        <div className="bookings-list">
          {filteredBookings.map((booking) => {
            const isConfirmed = booking.status === "CONFIRMED";
            const showStarted =
              new Date(booking.startTime).getTime() <= nowMs;
            const canCancel = isConfirmed && !showStarted;
            const seats = booking.seats || [];

            return (
              <article key={booking.id} className="booking-card">
                <div className="booking-poster-col">
                  <MoviePoster
                    title={booking.movieTitle}
                    posterUrl={booking.posterUrl}
                    language={booking.language}
                    genre={booking.genre}
                  />
                </div>

                <div className="booking-card-main">
                  <div className="booking-card-top">
                    <div>
                      <span className="booking-ref">{booking.reference}</span>
                      <h2>{booking.movieTitle}</h2>
                    </div>

                    <span
                      className={`status-badge ${
                        isConfirmed ? "status-confirmed" : "status-cancelled"
                      }`}
                    >
                      {isConfirmed ? (
                        <CheckCircle2 size={13} />
                      ) : (
                        <XCircle size={13} />
                      )}
                      {booking.status}
                    </span>
                  </div>

                  <div className="booking-meta-grid">
                    <div className="booking-meta-item">
                      <MapPin size={14} />
                      <span>
                        {booking.theatreName}
                        {booking.city ? `, ${booking.city}` : ""} ·{" "}
                        {booking.screenName}
                      </span>
                    </div>

                    <div className="booking-meta-item">
                      <Calendar size={14} />
                      <span>
                        {formatShowDate(booking.startTime)} at{" "}
                        {formatShowTime(booking.startTime)}
                      </span>
                    </div>
                  </div>

                  <div className="booking-seats-row">
                    <div className="ticket-seat-chips">
                      {seats.map((seat) => (
                        <span key={seat.seatLabel} className="seat-chip">
                          {seat.seatLabel}
                        </span>
                      ))}
                    </div>

                    <div className="booking-amount">
                      <small>Total</small>
                      <strong>{formatPrice(booking.totalAmount)}</strong>
                    </div>
                  </div>

                  {booking.createdAt && (
                    <p className="booking-timestamp">
                      Booked {formatDbTimestamp(booking.createdAt)}
                      {booking.cancelledAt
                        ? ` · Cancelled ${formatDbTimestamp(booking.cancelledAt)}`
                        : ""}
                    </p>
                  )}
                </div>

                <div className="booking-card-actions">
                  <button
                    type="button"
                    className="gold-button"
                    onClick={() => setSelectedTicket(booking)}
                  >
                    <QrCode size={15} />
                    View Ticket
                  </button>

                  {canCancel && (
                    <button
                      type="button"
                      className="danger-button"
                      onClick={() => setCancelTarget(booking)}
                    >
                      <Trash2 size={15} />
                      Cancel Booking
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <TicketModal
        booking={selectedTicket}
        onClose={() => setSelectedTicket(null)}
      />

      {cancelTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm booking cancellation"
          onClick={() => !cancellingId && setCancelTarget(null)}
        >
          <div
            className="confirm-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="confirm-dialog-head">
              <div className="confirm-dialog-title">
                <AlertTriangle size={20} className="gold-text" />
                <h3>Cancel Booking?</h3>
              </div>
              <button
                type="button"
                className="icon-button"
                disabled={Boolean(cancellingId)}
                onClick={() => setCancelTarget(null)}
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            <p className="confirm-dialog-body">
              Are you sure you want to cancel booking{" "}
              <strong>{cancelTarget.reference}</strong> for{" "}
              <strong>{cancelTarget.movieTitle}</strong>? Your reserved seats (
              {(cancelTarget.seats || []).map((s) => s.seatLabel).join(", ")})
              will immediately return to available inventory.
            </p>

            <div className="confirm-dialog-actions">
              <button
                type="button"
                className="gold-outline-button"
                disabled={Boolean(cancellingId)}
                onClick={() => setCancelTarget(null)}
              >
                Keep Booking
              </button>
              <button
                type="button"
                className="danger-button solid"
                disabled={Boolean(cancellingId)}
                onClick={handleConfirmCancellation}
              >
                {cancellingId ? "Cancelling..." : "Confirm Cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

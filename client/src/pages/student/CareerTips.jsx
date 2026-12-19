import { useEffect, useState } from "react";
import { RiLightbulbLine, RiTimeLine } from "react-icons/ri";
import { apiClient, getErrorMessage } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const CareerTips = () => {
  const [tips, setTips] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeCategory, setActiveCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiClient
      .get(apiUrl("/api/placement/career-tips"))
      .then((res) => {
        if (!active) return;
        setTips(res.data?.tips || []);
        setCategories(res.data?.categories || []);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visible =
    activeCategory === "All"
      ? tips
      : tips.filter((t) => t.category === activeCategory);

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Resources</p>
          <h1 className="career-title">Career Tips &amp; Interview Prep</h1>
          <p className="career-subtitle">
            Curated guides for resumes, technical interviews, and placement readiness.
          </p>
        </div>
      </div>

      {error && <div className="career-banner error">{error}</div>}

      <div className="career-tabs">
        {["All", ...categories].map((cat) => (
          <button
            key={cat}
            type="button"
            className={`career-tab ${activeCategory === cat ? "active" : ""}`}
            onClick={() => setActiveCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading career tips...</div>
      ) : visible.length === 0 ? (
        <div className="career-empty">No career tips available yet.</div>
      ) : (
        <div className="career-cards-grid">
          {visible.map((tip) => (
            <div key={tip.id} className="career-item-card">
              <div className="career-card-head">
                <span className="badge badge-primary">{tip.category}</span>
                <span className="career-meta-item" style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                  <RiTimeLine /> {tip.readTime || "4 min read"}
                </span>
              </div>
              <h3 style={{ margin: 0, fontSize: "1.08rem", fontWeight: 700, display: "flex", alignItems: "center", gap: "0.45rem" }}>
                <RiLightbulbLine color="#22d3ee" /> {tip.title}
              </h3>
              <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--text-secondary)", lineHeight: 1.65 }}>
                {tip.content || tip.summary}
              </p>
              <div style={{ marginTop: "auto", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                By {tip.author || "SkillSync Career Team"}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CareerTips;

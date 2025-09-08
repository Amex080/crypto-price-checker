import { Router } from "express";
import { getNormalizedPrice } from "./services/priceService.js";

const router = Router();

router.get("/", (req, res) => {
  res.render("pages/home");
});

router.get("/price", async (req, res) => {
  const coin = (req.query.coin || "").trim();
  const currency = (req.query.currency || "").trim();

  if (!coin || !currency) {
    return res.status(400).render("pages/result", {
      error: "Please provide both coin and currency.",
      data: null
    });
  }

  try {
    const data = await getNormalizedPrice(coin, currency);
    if (!data) {
      return res.status(404).render("pages/result", {
        error: "No price found for that pair.",
        data: null
      });
    }
    res.render("pages/result", { error: null, data });
  } catch (err) {
    console.error(err?.message || err);
    res.status(500).render("pages/result", {
      error: "Error fetching price. Try again.",
      data: null
    });
  }
});

export default router;

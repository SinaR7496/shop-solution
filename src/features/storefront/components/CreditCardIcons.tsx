import Image from "next/image";

export interface CardIconInfo {
  name: string;
  src: string;
}

export const ACCEPTED_CREDIT_CARDS: CardIconInfo[] = [
  { name: "Visa", src: "/assets/icons/cards/visa.svg" },
  { name: "Mastercard", src: "/assets/icons/cards/mastercard.svg" },
  { name: "American Express", src: "/assets/icons/cards/american-express.svg" },
  { name: "Maestro", src: "/assets/icons/cards/maestro.svg" },
  { name: "Discover", src: "/assets/icons/cards/discover.svg" },
  { name: "Diners Club", src: "/assets/icons/cards/diners.svg" },
];

export default function CreditCardIcons({
  className = "",
  size = "md",
  brand,
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
  brand?: string;
}) {
  const dimensions =
    size === "sm"
      ? { width: 34, height: 22 }
      : size === "lg"
        ? { width: 48, height: 32 }
        : { width: 40, height: 26 };

  const matchedCards = brand
    ? ACCEPTED_CREDIT_CARDS.filter(
        (c) => c.name.toLowerCase() === brand.toLowerCase(),
      )
    : [];

  const cards = matchedCards.length > 0 ? matchedCards : ACCEPTED_CREDIT_CARDS;

  return (
    <div
      className={`flex items-center gap-1.5 flex-wrap ${className}`}
      role="list"
      aria-label={brand ? `${brand} card` : "Accepted credit cards"}
    >
      {cards.map((card) => (
        <div
          key={card.name}
          role="listitem"
          className="inline-flex items-center justify-center p-0.5 shadow-xs transition-transform hover:scale-105"
          style={{
            border: "1px solid var(--color-frame)",
            background: "#ffffff",
            borderRadius: "var(--radius)",
          }}
          title={card.name}
        >
          <Image
            src={card.src}
            alt={card.name}
            width={dimensions.width}
            height={dimensions.height}
            className="object-contain"
          />
        </div>
      ))}
    </div>
  );
}

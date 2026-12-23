import type { Prisma } from "@/generated/prisma/client";

type CampaignWindow = { startsAt: Date; endsAt: Date };

export function campaignStatus(campaign: CampaignWindow, now = new Date()) {
    if (now < campaign.startsAt) return "Scheduled";
    if (now >= campaign.endsAt) return "Ended";
    return "Active";
}

export function productPricing(
    product: {
        price: Prisma.Decimal;
        salePrice: Prisma.Decimal | null;
        saleCampaign: CampaignWindow | null;
    },
    now = new Date(),
) {
    const { price, salePrice, saleCampaign } = product;

    if (
        saleCampaign &&
        campaignStatus(saleCampaign, now) === "Active" &&
        salePrice?.gt(0) &&
        salePrice.lt(price)
    ) {
        return { price: salePrice, regularPrice: price, onSale: true };
    }

    return { price, regularPrice: price, onSale: false };
}
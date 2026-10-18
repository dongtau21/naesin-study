import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: vi.fn(), back: vi.fn(), refresh: vi.fn() }) }));
const uploadMaterial = vi.fn();
vi.mock("@/lib/uploadClient", () => ({ uploadMaterial: (i: unknown) => uploadMaterial(i), UPLOAD_FAILED: "x" }));

import { UploadScreen } from "@/app/(app)/materials/new/UploadScreen";

beforeEach(() => [replace, uploadMaterial].forEach((f) => f.mockReset()));

describe("UploadScreen", () => {
  it("walks kind → subject → files and uploads a textbook with the exam page range", async () => {
    uploadMaterial.mockResolvedValue({ ok: true, id: "m1" });
    render(<UploadScreen ranges={{ english: "3과~5과, 교과서 80~132쪽" }} />);
    await userEvent.click(screen.getByRole("button", { name: /교과서/ }));
    await userEvent.click(screen.getByRole("button", { name: "다음" }));
    await userEvent.click(screen.getByRole("button", { name: "영어" }));
    expect(screen.getByLabelText("시작 쪽")).toHaveValue(80);
    expect(screen.getByLabelText("끝 쪽")).toHaveValue(132);
    await userEvent.click(screen.getByRole("button", { name: "다음" }));
    const pdf = new File([new Uint8Array(10)], "eng.pdf", { type: "application/pdf" });
    await userEvent.upload(screen.getByLabelText("파일 고르기"), pdf);
    await userEvent.click(screen.getByRole("button", { name: "올리기" }));
    expect(uploadMaterial.mock.calls[0][0]).toMatchObject({
      kind: "textbook",
      subject: "english",
      title: "영어 교과서",
      range: { from: 80, to: 132 },
    });
    expect(replace).toHaveBeenCalledWith("/materials/m1");
  });

  it("shows why a file can't be used before uploading", async () => {
    render(<UploadScreen ranges={{}} />);
    await userEvent.click(screen.getByRole("button", { name: /교과서/ }));
    await userEvent.click(screen.getByRole("button", { name: "다음" }));
    await userEvent.click(screen.getByRole("button", { name: "영어" }));
    await userEvent.click(screen.getByRole("button", { name: "다음" }));
    const photo = new File([new Uint8Array(10)], "a.jpg", { type: "image/jpeg" });
    await userEvent.upload(screen.getByLabelText("파일 고르기"), photo, { applyAccept: false });
    expect(screen.getByText("교과서는 PDF로 올려 주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "올리기" })).toBeDisabled();
  });

  it("skips the subject step for a notice and offers the camera for photos", async () => {
    render(<UploadScreen ranges={{}} />);
    await userEvent.click(screen.getByRole("button", { name: /범위표/ }));
    await userEvent.click(screen.getByRole("button", { name: "다음" }));
    expect(screen.getByLabelText("사진 찍기")).toHaveAttribute("capture", "environment");
  });
});

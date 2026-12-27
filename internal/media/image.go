package media

import (
	"bytes"
	"errors"
	"fmt"
	"image"
	"image/color"
	_ "image/jpeg"
	_ "image/png"
	"math"

	"github.com/HugoSmits86/nativewebp"
	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

const (
	BannerWidth   = 1200
	BannerHeight  = 400
	MaxImageBytes = 10 << 20 // 10 MB
	MaxAudioBytes = 50 << 20 // 50 MB
)

var (
	ErrImageTooLarge = errors.New("image exceeds 10MB limit")
	ErrInvalidImage  = errors.New("unsupported or invalid image format")
)

// DecodeImage decodes JPG, PNG, or WebP bytes.
func DecodeImage(data []byte) (image.Image, string, error) {
	if len(data) == 0 {
		return nil, "", ErrInvalidImage
	}
	if len(data) > MaxImageBytes {
		return nil, "", ErrImageTooLarge
	}
	img, format, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, "", fmt.Errorf("%w: %v", ErrInvalidImage, err)
	}
	return img, format, nil
}

// CenterCropResize crops src to match target aspect ratio from the center and scales to dstW x dstH.
func CenterCropResize(src image.Image, dstW, dstH int) *image.RGBA {
	sb := src.Bounds()
	srcW, srcH := sb.Dx(), sb.Dy()

	targetRatio := float64(dstW) / float64(dstH)
	srcRatio := float64(srcW) / float64(srcH)

	var cropRect image.Rectangle
	if srcRatio > targetRatio {
		// Source is wider than target -> crop width
		newW := int(math.Round(float64(srcH) * targetRatio))
		if newW < 1 {
			newW = 1
		}
		x0 := sb.Min.X + (srcW-newW)/2
		cropRect = image.Rect(x0, sb.Min.Y, x0+newW, sb.Max.Y)
	} else {
		// Source is taller than target -> crop height
		newH := int(math.Round(float64(srcW) / targetRatio))
		if newH < 1 {
			newH = 1
		}
		y0 := sb.Min.Y + (srcH-newH)/2
		cropRect = image.Rect(sb.Min.X, y0, sb.Max.X, y0+newH)
	}

	dst := image.NewRGBA(image.Rect(0, 0, dstW, dstH))
	draw.CatmullRom.Scale(dst, dst.Bounds(), src, cropRect, draw.Over, nil)
	return dst
}

// ProcessBanner decodes an image, center-crops it to 1200x400, and encodes it as WebP.
func ProcessBanner(data []byte) ([]byte, error) {
	img, _, err := DecodeImage(data)
	if err != nil {
		return nil, err
	}
	cropped := CenterCropResize(img, BannerWidth, BannerHeight)
	var buf bytes.Buffer
	if err := nativewebp.Encode(&buf, cropped, nil); err != nil {
		return nil, fmt.Errorf("encode webp: %w", err)
	}
	return buf.Bytes(), nil
}

// ExtractAccentColors computes dominant and secondary hex accent colors from an image.
func ExtractAccentColors(img image.Image) (string, string) {
	thumb := CenterCropResize(img, 64, 64)
	type bucket struct {
		rSum, gSum, bSum float64
		weight           float64
	}
	// Quantize into 8x8x8 RGB buckets, weighting saturated mid-brightness pixels higher.
	buckets := make(map[uint16]*bucket)
	b := thumb.Bounds()
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			c := color.RGBAModel.Convert(thumb.At(x, y)).(color.RGBA)
			rf, gf, bf := float64(c.R)/255.0, float64(c.G)/255.0, float64(c.B)/255.0
			maxC := math.Max(rf, math.Max(gf, bf))
			minC := math.Min(rf, math.Min(gf, bf))
			sat := 0.0
			if maxC > 0 {
				sat = (maxC - minC) / maxC
			}
			// Ignore near-black or near-white unless nothing else exists
			w := 0.15 + sat*2.5
			if maxC < 0.12 || (minC > 0.90 && sat < 0.1) {
				w = 0.05
			}
			key := uint16(c.R>>5)<<6 | uint16(c.G>>5)<<3 | uint16(c.B>>5)
			bk := buckets[key]
			if bk == nil {
				bk = &bucket{}
				buckets[key] = bk
			}
			bk.rSum += float64(c.R) * w
			bk.gSum += float64(c.G) * w
			bk.bSum += float64(c.B) * w
			bk.weight += w
		}
	}

	var best *bucket
	for _, bk := range buckets {
		if best == nil || bk.weight > best.weight {
			best = bk
		}
	}
	if best == nil || best.weight == 0 {
		return "#1DB954", "#1ED760"
	}

	r := clampByte(best.rSum / best.weight)
	g := clampByte(best.gSum / best.weight)
	bl := clampByte(best.bSum / best.weight)
	primary := fmt.Sprintf("#%02X%02X%02X", r, g, bl)

	// Derive a complementary/lighter secondary color
	r2 := clampByte(float64(r)*0.75 + 64)
	g2 := clampByte(float64(g)*0.75 + 64)
	b2 := clampByte(float64(bl)*0.75 + 64)
	secondary := fmt.Sprintf("#%02X%02X%02X", r2, g2, b2)
	return primary, secondary
}

func clampByte(v float64) uint8 {
	if v < 0 {
		return 0
	}
	if v > 255 {
		return 255
	}
	return uint8(math.Round(v))
}

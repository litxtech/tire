package expo.modules.sigovideoeffects

import io.livekit.reactnative.webrtc.videoEffects.VideoFrameProcessor
import livekit.org.webrtc.JavaI420Buffer
import livekit.org.webrtc.SurfaceTextureHelper
import livekit.org.webrtc.VideoFrame
import java.nio.ByteBuffer

/**
 * I420 duzlemlerine 256 girdili LUT uygulayan dinamik renk isleyicisi.
 * Spesifikasyon EffectSpecs deposundan okunur; canli katalog guncellendiginde
 * yeni efektler ayni sinifla calisir. Her setVideoEffects cagrisinda fabrika
 * yeni bir ornek urettigi icin ornek tamponlari ayni cagri icinde yarismaz.
 */
class ColorLutProcessor(name: String) : VideoFrameProcessor {

  private val lutY = ByteArray(256)
  private val lutU = ByteArray(256)
  private val lutV = ByteArray(256)

  private var out: JavaI420Buffer? = null
  private var scratch: ByteArray? = null

  init {
    configure(EffectSpecs.get(name))
  }

  private fun configure(spec: EffectSpec) {
    buildLumaLut(lutY, spec)
    buildPlaneLut(lutU, spec.uScale, spec.uOffset)
    buildPlaneLut(lutV, spec.vScale, spec.vOffset)
  }

  override fun process(frame: VideoFrame, textureHelper: SurfaceTextureHelper): VideoFrame {
    // Girdi kadraji dokusu (kamera) I420'ye cevrilir; donus null ise orijinal
    // kadraj referans artirilip aynen iade edilir.
    val src = try {
      frame.buffer.toI420()
    } catch (t: Throwable) {
      null
    } ?: run {
      frame.retain()
      return frame
    }
    try {
      val width = src.width
      val height = src.height
      var buf = out
      if (buf == null || buf.width != width || buf.height != height) {
        buf?.release()
        buf = JavaI420Buffer.allocate(width, height)
        out = buf
      }
      applyPlanes(src, buf)
      buf.retain()
      return VideoFrame(buf, frame.rotation, frame.timestampNs)
    } catch (t: Throwable) {
      frame.retain()
      return frame
    } finally {
      src.release()
    }
  }

  private fun applyPlanes(src: VideoFrame.I420Buffer, dst: VideoFrame.I420Buffer) {
    val w = dst.width
    val h = dst.height
    copyPlane(src.dataY, src.strideY, dst.dataY, dst.strideY, w, h, lutY)
    val cw = (w + 1) / 2
    val ch = (h + 1) / 2
    copyPlane(src.dataU, src.strideU, dst.dataU, dst.strideU, cw, ch, lutU)
    copyPlane(src.dataV, src.strideV, dst.dataV, dst.strideV, cw, ch, lutV)
  }

  private fun copyPlane(
    src: ByteBuffer,
    srcStride: Int,
    dst: ByteBuffer,
    dstStride: Int,
    width: Int,
    height: Int,
    lut: ByteArray
  ) {
    var row = scratch
    if (row == null || row.size < width) {
      row = ByteArray(width)
      scratch = row
    }
    for (y in 0 until height) {
      src.position(y * srcStride)
      src.get(row, 0, width)
      for (x in 0 until width) {
        row[x] = lut[row[x].toInt() and 0xFF]
      }
      dst.position(y * dstStride)
      dst.put(row, 0, width)
    }
  }

  companion object {
    /**
     * Spesifikasyon -> LUT:
     * once dogrusal parlaklik/kontrast, sonra gama, solarize ve posterize.
     * U (mavi-sari) ve V (kirmizi-turkuaz) duzlemleri renk sapmasini tasir.
     */
    private fun buildLumaLut(lut: ByteArray, spec: EffectSpec) {
      val base = 128.0 * (1.0 - spec.yScale) + spec.yOffset
      val levels = spec.posterize - 1
      for (i in 0..255) {
        var v = (i * spec.yScale + base).coerceIn(0.0, 255.0)
        if (spec.gamma != 1.0) {
          v = 255.0 * Math.pow(v / 255.0, spec.gamma)
        }
        if (spec.solarize > 0.0 && v >= spec.solarize) {
          v = 255.0 - v
        }
        if (spec.posterize >= 2) {
          v = Math.round(v * levels / 255.0) * (255.0 / levels)
        }
        lut[i] = Math.round(v).coerceIn(0L, 255L).toByte()
      }
    }

    private fun buildPlaneLut(lut: ByteArray, scale: Double, offset: Double) {
      val base = 128.0 * (1.0 - scale) + offset
      for (i in 0..255) {
        val v = Math.round(i * scale + base)
        lut[i] = (if (v < 0L) 0L else if (v > 255L) 255L else v).toByte()
      }
    }
  }
}

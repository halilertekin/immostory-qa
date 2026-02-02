import subprocess
import os
import json
from typing import List, Dict
from PIL import Image, ImageDraw, ImageFont

class RealEstateVideoGenerator:
    """
    Production-ready video generator using FFmpeg and Pillow.
    Features: Blurred background, Ken Burns effect, Custom Overlays, xfade transitions.
    """
    
    def __init__(self, output_path: str = "output.mp4"):
        self.output_path = output_path
        self.width = 1920
        self.height = 1080
        self.fps = 30
        self.transition_duration = 0.5
        self.slide_duration = 5.0

    def _create_overlay(self, metadata: Dict[str, str], output_img: str):
        """Creates a semi-transparent lower-third overlay using Pillow."""
        img = Image.new('RGBA', (self.width, self.height), (0, 0, 0, 0))
        draw = ImageDraw.Draw(img)
        
        # Lower third bar (semi-transparent dark)
        bar_height = 180
        bar_y = self.height - bar_height - 50
        draw.rectangle([50, bar_y, self.width - 50, bar_y + bar_height], fill=(0, 0, 0, 180))
        
        # Text styling
        try:
            # Adjust paths for fonts as needed
            font_bold = ImageFont.truetype("Arial Bold.ttf", 60)
            font_light = ImageFont.truetype("Arial.ttf", 40)
        except:
            font_bold = ImageFont.load_default()
            font_light = ImageFont.load_default()

        # Draw Price and Specs
        draw.text((100, bar_y + 30), metadata.get('price', ''), font=font_bold, fill=(255, 255, 255, 255))
        draw.text((100, bar_y + 100), f"{metadata.get('address', '')} | {metadata.get('specs', '')}", 
                  font=font_light, fill=(200, 200, 200, 255))
        
        img.save(output_img)

    def _generate_filter_complex(self, images: List[str], overlay_path: str) -> str:
        """
        Constructs a complex FFmpeg filter chain.
        - [i:v] Scale & Pad with blurred background
        - [i:v] Ken Burns (zoompan)
        - [i:v] xfade transitions
        """
        filters = []
        n = len(images)
        
        # 1. Pre-process each image: blurred background + scale + zoompan
        for i in range(n):
            # blurred bg logic: 
            # 1. scale-crop to fill screen, boxblur it.
            # 2. scale original to fit screen.
            # 3. overlay original on blurred.
            # 4. Apply zoompan.
            filters.append(
                f"[{i}:v]scale={self.width}:{self.height}:force_original_aspect_ratio=increase,crop={self.width}:{self.height},boxblur=20:10[bg{i}]; "
                f"[{i}:v]scale={self.width}:{self.height}:force_original_aspect_ratio=decrease[fg{i}]; "
                f"[bg{i}][fg{i}]overlay=(W-w)/2:(H-h)/2[base{i}]; "
                f"[base{i}]zoompan=z='min(zoom+0.001,1.1)':d={int(self.slide_duration * self.fps)}:s={self.width}x{self.height}:fps={self.fps},setsar=1[v{i}]"
            )

        # 2. Apply xfade transitions
        current_v = "v0"
        offset = self.slide_duration - self.transition_duration
        for i in range(1, n):
            next_v = f"v{i}"
            out_v = f"f{i}"
            filters.append(f"[{current_v}][{next_v}]xfade=transition=fade:duration={self.transition_duration}:offset={offset}[{out_v}]")
            current_v = out_v
            offset += (self.slide_duration - self.transition_duration)

        # 3. Add permanent metadata overlay
        filters.append(f"[{current_v}][{n}:v]overlay=0:0[final]")
        
        return "; ".join(filters)

    def generate(self, images: List[str], metadata: Dict[str, str], audio_path: str):
        overlay_tmp = "overlay_tmp.png"
        self._create_overlay(metadata, overlay_tmp)
        
        # Build command
        cmd = ["ffmpeg", "-y"]
        
        # Image inputs
        for img in images:
            cmd.extend(["-loop", "1", "-t", str(self.slide_duration), "-i", img])
            
        # Overlay input
        cmd.extend(["-i", overlay_tmp])
        
        # Audio input (looping)
        cmd.extend(["-stream_loop", "-1", "-i", audio_path])
        
        # Filter complex
        filter_complex = self._generate_filter_complex(images, overlay_tmp)
        cmd.extend(["-filter_complex", filter_complex])
        
        # Mapping & Output
        cmd.extend([
            "-map", "[final]",
            "-map", f"{len(images) + 1}:a", # Audio is the last input
            "-c:v", "libx264",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac",
            "-shortest", 
            "-t", str(len(images) * (self.slide_duration - self.transition_duration) + self.transition_duration),
            self.output_path
        ])
        
        print(f"Executing: {' '.join(cmd)}")
        try:
            subprocess.run(cmd, check=True)
            print(f"Successfully generated: {self.output_path}")
        except subprocess.CalledProcessError as e:
            print(f"Error during video generation: {e}")
        finally:
            if os.path.exists(overlay_tmp):
                os.remove(overlay_tmp)

if __name__ == "__main__":
    # Example usage
    images = ["test1.jpg", "test2.jpg", "test3.jpg"] # Create these or use local paths
    metadata = {
        'price': '€489.000',
        'address': 'Antwerp, Belgium',
        'specs': '3 Bed | 2 Bath | 145m²'
    }
    # generator = RealEstateVideoGenerator()
    # generator.generate(images, metadata, "background.mp3")

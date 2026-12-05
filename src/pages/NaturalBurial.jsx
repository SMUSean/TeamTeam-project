/**
 * Purpose: Main component displaying information about Natural Burial.
 * Parameters: None
 * @author Thomas Lama, Freddy Rideout, Jaden Eisenhauer, Ashesh Pahari
 */
import React, { useEffect, useRef, useState } from "react";
import { FaVolumeUp, FaPause } from "react-icons/fa"; // Import icons from react-icons
import backGmarker from "../assets/backGmarker.jpg"; // Import the background image for Marker Options
import burialOptionImage from "../assets/burialOption.jpg"; // Import the Burial Option background image
import firstpic from "../assets/firstpic.jpg"; // Import the firstpic background image
import GPSImage from "../assets/GPS.png"; // Correct relative import
import pineboxImage from "../assets/pinebox.jpg"; // Import the Pinebox image
import shroudImage from "../assets/shroud.jpg"; // Import the Shroud image
import smallBushImage from "../assets/smallBush.jpg";
import WoodpostImage from "../assets/Woodpost.png";

function NaturalBurial() {
  const [speakingText, setSpeakingText] = useState(""); // Track which text is currently being spoken

  /**
   * Handles text-to-speech functionality.
   * Toggles speech synthesis for the provided text.
   *
   * @author Raish Raj Joshi
   *
   * @param {string} text - Text to be spoken.
   */
  const handleSpeakText = (text) => {
    if (speakingText === text) {
      // Pause if the same text is being spoken
      window.speechSynthesis.pause();
      window.speechSynthesis.cancel(); // Stop any ongoing speech immediately
      setSpeakingText(""); // Reset the speaking text
    } else {
      // Stop current speech and start new text
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-CA";

      utterance.onend = () => {
        setSpeakingText(""); // Reset after speaking
      };

      window.speechSynthesis.speak(utterance);
      setSpeakingText(text); // Update speaking text
    }
  };

  // State to track visibility of sections
  const [isNaturalInView, setIsNaturalInView] = useState(false);
  const [isBurialOptionsInView, setIsBurialOptionsInView] = useState(false);
  const [isMarkerOptionsInView, setIsMarkerOptionsInView] = useState(false);

  // Refs for each section
  const naturalBurialRef = useRef(null);
  const burialOptionsRef = useRef(null);
  const markerOptionsRef = useRef(null);

  // Use IntersectionObserver to detect when Natural Burial is in view
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsNaturalInView(entry.isIntersecting); // Update visibility state
      },
      {
        threshold: 0.15, // Trigger when 50% of the section is visible
      }
    );

    const currentNaturalBurialRef = naturalBurialRef.current;
    if (currentNaturalBurialRef) {
      observer.observe(currentNaturalBurialRef); // Observe the section
    }

    return () => {
      if (currentNaturalBurialRef) {
        observer.unobserve(currentNaturalBurialRef); // Clean up observer
      }
    };
  }, []);

  // Use IntersectionObserver to detect when Burial Options is in view
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsBurialOptionsInView(entry.isIntersecting); // Update visibility state
      },
      {
        threshold: 0.15, // Trigger when 50% of the section is visible
      }
    );

    const currentBurialOptionsRef = burialOptionsRef.current;
    if (currentBurialOptionsRef) {
      observer.observe(currentBurialOptionsRef); // Observe the section
    }

    return () => {
      if (currentBurialOptionsRef) {
        observer.unobserve(currentBurialOptionsRef); // Clean up observer
      }
    };
  }, []);

  // Use IntersectionObserver to detect when Marker Options is in view
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsMarkerOptionsInView(entry.isIntersecting); // Update visibility state
      },
      {
        threshold: 0.15, // Trigger when 50% of the section is visible
      }
    );

    const currentMarkerOptionsRef = markerOptionsRef.current;
    if (currentMarkerOptionsRef) {
      observer.observe(currentMarkerOptionsRef); // Observe the section
    }

    return () => {
      if (currentMarkerOptionsRef) {
        observer.unobserve(currentMarkerOptionsRef); // Clean up observer
      }
    };
  }, []);

  return (
    <div className="w-full bg-gradient-to-r from-light-background to-light-border dark:from-dark-background dark:to-dark-border 
      text-light-whiteText dark:text-dark-text">
      {/* Full Page Background Section for Natural Burial */}
      <div
        ref={naturalBurialRef}
        className={`bg-cover bg-center min-h-[calc(100dvh-4rem)] md:h-dvh py-10 ${isNaturalInView ? "opacity-100" : "opacity-0"}`}
        style={{ backgroundImage: `url(${firstpic})`, transition: "opacity 0.5s ease-in-out" }} // Full-page background image for Natural Burial
      >

        {/* Title and Description of Natural Burial */}
        <div className="flex flex-col min-h-[calc(100dvh-4rem)] md:h-full z-10 text-center place-items-center justify-center px-5 sm:px-8">
          <h1 className="w-full text-3xl sm:text-5xl md:text-[6vmin] font-extrabold text-shadow-lg">
            Natural Burial
          </h1>

          <p className="w-full max-w-3xl text-base sm:text-lg md:text-[3vmin] leading-relaxed sm:leading-loose">
            Natural burial is an eco-friendly approach to burial where the body
            is returned to the earth with minimal environmental impact, using
            biodegradable materials and without harmful chemicals.
          </p>
          <button
              onClick={() =>
                handleSpeakText(
                  "Natural burial is an eco-friendly approach to burial where the body is returned to the earth with minimal environmental impact, using biodegradable materials and without harmful chemicals."
                )
              }
              className="bg-transparent text-blue-500 hover:text-blue-700 rounded-full shadow-lg hover:bg-light-primary transition-all duration-300"
              aria-label="Read out loud"
            >
              {speakingText ===
                "Natural burial is an eco-friendly approach to burial where the body is returned to the earth with minimal environmental impact, using biodegradable materials and without harmful chemicals." ? (
                <FaPause className="text-xl" />
              ) : (
                <FaVolumeUp className="text-xl" />
              )}
            </button>
        </div>
      </div>

      {/* Burial Options Section with Full Page Background */}
      <div
        ref={burialOptionsRef}
        className={`bg-cover bg-center w-full min-h-[calc(100dvh-4rem)] md:h-dvh py-6 ${isBurialOptionsInView ? "opacity-100" : "opacity-0"}`}
        style={{ backgroundImage: `url(${burialOptionImage})`, transition: "opacity 0.5s ease-in-out" }} // Full-page background image for Burial Options
      >

        {/* Burial Options Header */}
        <h2 className="text-3xl sm:text-4xl md:text-[5vmin] w-full h-auto md:h-[7%] font-bold z-10 text-center">
          Burial Options
        </h2>
        <p className="text-base sm:text-lg md:text-[4vmin] w-full h-auto md:h-[7%] mt-2 px-4 z-10 text-center">
          Here are some natural burial options:
        </p>

        <div className="grid grid-cols-1 gap-8 w-full px-5 pt-8 pb-10 place-items-center justify-center md:grid-cols-2 md:grid-rows-3 md:h-[86%] md:gap-0 md:px-0 md:pt-0 md:pb-0 md:overflow-hidden">
          {/* Burial Option 1: Pinebox */}
          <div className="w-full max-w-sm h-full col-span-1 md:row-span-3 text-center place-items-center z-10">
            <img
              src={pineboxImage}
              alt="Pinebox"
              className="w-44 sm:w-52 md:w-[60%] mx-auto rounded-full shadow-lg"
            />
            <h1 className="text-2xl md:text-[4vmin] mt-3">Pinebox</h1>

            <div className="text-base sm:text-lg md:text-[4vmin]">
              <p>
                A biodegradable pine box with no <br /> non-biodegradable
                materials.
              </p>
              <button
                onClick={() =>
                  handleSpeakText(
                    "A biodegradable pine box with no non-biodegradable materials."
                  )
                }
                className="bg-transparent text-blue-500 hover:text-blue-700 rounded-full shadow-lg hover:bg-light-primary transition-all duration-300"
                aria-label="Read out loud"
              >
                {speakingText ===
                  "A biodegradable pine box with no non-biodegradable materials." ? (
                  <FaPause className="text-xl" />
                ) : (
                  <FaVolumeUp className="text-xl" />
                )}
              </button>
            </div>
          </div>
          
          {/* Burial Option 2: Shroud */}
          <div className="col-span-1 w-full max-w-sm h-full place-items-center text-center z-10">
            <img
              src={shroudImage}
              alt="Shroud"
              className="w-44 sm:w-52 md:w-[50%] mx-auto rounded-full shadow-lg"
            />
            <h3 className="text-2xl md:text-[4vmin] mt-3">Shroud</h3>
            <p className="text-base sm:text-lg md:text-[4vmin]">
              A simple biodegradable cloth shroud.&nbsp;
            </p>
            <button
              onClick={() =>
                handleSpeakText("A simple biodegradable cloth shroud.")
              }
              className="bg-transparent text-blue-500 hover:text-blue-700 rounded-full shadow-lg hover:bg-light-primary transition-all duration-300"
              aria-label="Read out loud"
            >
              {speakingText === "A simple biodegradable cloth shroud." ? (
                <FaPause className="text-xl" />
              ) : (
                <FaVolumeUp className="text-xl" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Marker Options Section with Full Page Background Image */}
      <div
        ref={markerOptionsRef}
        className={`w-full min-h-[calc(100dvh-4rem)] md:h-dvh py-6 md:py-0 ${isMarkerOptionsInView ? "opacity-100" : "opacity-0"}`}
        style={{ backgroundImage: `url(${backGmarker})`, transition: "opacity 0.5s ease-in-out" }} // Full-page background image for Marker Options
      >
        {/* Marker Options Content */}
        <div className="w-full h-full z-10">
          {/* Marker Options Header */}
          <h1 className="h-auto md:h-[10%] text-3xl sm:text-4xl md:text-[6vmin] font-bold z-10 text-center">
            Marker Options
          </h1>
          <p className="h-auto md:h-[7%] text-base sm:text-lg md:text-[4vmin] px-4 mt-2 z-10 text-center">
            Here are some marker options for natural burials:
          </p>

          {/* Options Container with Flexbox */}
          <div className="flex flex-col md:flex-row w-full h-auto md:h-[83%] items-center justify-center gap-8 md:gap-[2.5%] px-5 md:px-0 pt-8 md:pt-0">
            {/* Marker Option 1: Small Bush */}
            <div className="flex flex-col w-full max-w-sm md:w-[30%] h-full items-center text-center">
              <p className="h-auto md:h-[15%] text-2xl md:text-[6vmin]">
                Small Bush
              </p>

              {/* Small Bush Image */}
              <img
                src={smallBushImage}
                alt="Small Bush"
                className="w-full h-52 md:h-[55%] mt-4 object-cover rounded"
              />

              <p className="h-auto md:h-[15%] text-base md:text-[4vmin] mt-4">
                A small bush or shrub can be planted to mark the burial site.
              </p>

              <button
                onClick={() =>
                  handleSpeakText(
                    " A small bush or shrub can be planted to mark the burial site."
                  )
                }
                className="h-auto md:h-[5%] p-2 bg-transparent text-blue-500 hover:text-blue-700 rounded-full shadow-lg hover:bg-light-primary transition-all duration-300"
                aria-label="Read out loud"
              >
                {speakingText ===
                  " A small bush or shrub can be planted to mark the burial site." ? (
                  <FaPause className="text-xl" />
                ) : (
                  <FaVolumeUp className="text-xl" />
                )}
              </button>
            </div>

            {/* Marker Option 2: GPS Coordinate/ No Marker */}
            <div className="flex flex-col w-full max-w-sm md:w-[30%] h-full items-center text-center">
              <p className="h-auto md:h-[15%] text-2xl md:text-[6vmin]">
                GPS Coordinate
              </p>

              {/* GPS Image */}
              <img
                src={GPSImage}
                alt="GPS Coordinate"
                className="w-full h-52 md:h-[55%] mt-4 object-cover rounded"
              />

              <p className="h-auto md:h-[15%] text-base md:text-[4vmin] mt-4">
                Identify with GPS coordinates, rather than a physical marker.
              </p>

              <button
                onClick={() =>
                  handleSpeakText(
                    " The burial site can be identified by GPS coordinates, without a physical marker."
                  )
                }
                className="h-auto md:h-[5%] p-2 bg-transparent text-blue-500 hover:text-blue-700 rounded-full shadow-lg hover:bg-light-primary transition-all duration-300"
                aria-label="Read out loud"
              >
                {speakingText ===
                  " The burial site can be identified by GPS coordinates, without a physical marker." ? (
                  <FaPause className="text-xl" />
                ) : (
                  <FaVolumeUp className="text-xl" />
                )}
              </button>
            </div>

            {/* Marker Option 3: Biodegradable Wood Post */}
            <div className="flex flex-col w-full max-w-sm md:w-[30%] h-full items-center text-center">
              <p className="h-auto md:h-[15%] text-2xl md:text-[6vmin]">
                Wood Post
              </p>

              <img
                src={WoodpostImage}
                alt="Wood Post"
                className="w-full h-52 md:h-[55%] mt-4 object-cover rounded"
              />

              <p className="h-auto md:h-[15%] text-base md:text-[4vmin] mt-4 text-center">
                A small, biodegradable wood post can be used as a marker.
              </p>

              <button
                onClick={() =>
                  handleSpeakText(
                    "A small, biodegradable wood post can be used as a marker."
                  )
                }
                className="h-auto md:h-[5%] p-2 bg-transparent text-blue-500 hover:text-blue-700 rounded-full shadow-lg hover:bg-light-primary transition-all duration-300"
                aria-label="Read out loud"
              >
                {speakingText ===
                  "A small, biodegradable wood post can be used as a marker." ? (
                  <FaPause className="text-xl" />
                ) : (
                  <FaVolumeUp className="text-xl" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default NaturalBurial;



